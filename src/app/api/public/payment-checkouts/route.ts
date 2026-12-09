import { randomUUID } from "node:crypto";
import { PaymentAttemptStatus, PaymentMethod, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { readLimitedBody } from "@/lib/read-limited-body";
import { readLimitedBody } from "@/lib/read-limited-body";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertTranzakLiveConfig, createTranzakPayment, TranzakError } from "@/lib/tranzak";

export const runtime = "nodejs";
const schema = z.object({ reference: z.string().min(10).max(80), method: z.nativeEnum(PaymentMethod) });

export async function POST(request: Request) {
  try {
    const rate = await enforceRateLimit(request, "public-payment-checkout", 3, 15 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  } catch {
    return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
  }

  try {
    const body = await readLimitedBody(request, 4096);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    const intent = await prisma.donationIntent.findUnique({
      where: { reference: input.reference },
      include: { campaign: { select: { active: true, targetCurrency: true, startsAt: true, endsAt: true } } },
    });
    if (!intent || intent.status === "PAID" || intent.status === "CLOSED") return NextResponse.json({ error: "INTENT_NOT_PAYABLE" }, { status: 409 });
    if (intent.currency !== "HTG") return NextResponse.json({ error: "ONLINE_WALLET_CURRENCY_NOT_SUPPORTED" }, { status: 400 });
    if (intent.campaign && (!intent.campaign.active || intent.campaign.targetCurrency !== "HTG"
      || (intent.campaign.startsAt && intent.campaign.startsAt > new Date())
      || (intent.campaign.endsAt && intent.campaign.endsAt < new Date()))) {
      return NextResponse.json({ error: "CAMPAIGN_UNAVAILABLE" }, { status: 409 });
    }

    assertTranzakLiveConfig();
    const result = await prisma.$transaction(async tx => {
      const latestIntent = await tx.donationIntent.findUnique({ where: { id: intent.id }, select: { status: true } });
      if (!latestIntent || latestIntent.status === "PAID" || latestIntent.status === "CLOSED") throw new Error("INTENT_NOT_PAYABLE");
      const active = await tx.paymentAttempt.findFirst({
        where: { donationIntentId: intent.id, status: { in: [PaymentAttemptStatus.PENDING, PaymentAttemptStatus.PROCESSING] } },
        orderBy: { createdAt: "desc" },
      });
      if (active) {
        if (active.paymentMethod !== input.method) throw new Error("CHECKOUT_METHOD_ALREADY_SELECTED");
        if (active.paymentUrl) return { existing: true as const, attempt: active };
        throw new Error("CHECKOUT_IN_PROGRESS");
      }
      const reference = "SOATY-PAY-" + randomUUID().replaceAll("-", "").toUpperCase();
      const attempt = await tx.paymentAttempt.create({
        data: { reference, provider: "TRANZAK", paymentMethod: input.method, amountMinor: intent.amountMinor, currency: intent.currency, donationIntentId: intent.id },
      });
      return { existing: false as const, attempt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.existing && result.attempt.paymentUrl) {
      return NextResponse.json({ paymentUrl: result.attempt.paymentUrl, reference: result.attempt.reference });
    }
    const attempt = result.attempt;
    try {
      const payment = await createTranzakPayment({
        amountMinor: intent.amountMinor, currency: "HTG", method: input.method,
        customerName: intent.name, customerEmail: intent.email, customerPhone: intent.phone,
        reference: attempt.reference, intentId: intent.id,
      });
      // A fast webhook may already have completed this attempt. Never downgrade it.
      await prisma.paymentAttempt.updateMany({
        where: { id: attempt.id, status: { in: [PaymentAttemptStatus.PENDING, PaymentAttemptStatus.PROCESSING] } },
        data: { providerTransactionId: payment.transactionId, providerAmountMinor: payment.amountMinor, providerCurrency: payment.currency, paymentUrl: payment.paymentUrl, status: PaymentAttemptStatus.PROCESSING },
      });
      return NextResponse.json({ paymentUrl: payment.paymentUrl, reference: attempt.reference }, { status: 201 });
    } catch (error) {
      // A timeout or 5xx may happen after the provider created the charge. Keep it pending
      // so reconciliation can query Tranzak by our reference instead of allowing a duplicate.
      const definitelyRejected = error instanceof TranzakError && /^TRANZAK_REQUEST_FAILED_4\d{2}$/.test(error.message);
      await prisma.paymentAttempt.updateMany({
        where: { id: attempt.id, status: { in: [PaymentAttemptStatus.PENDING, PaymentAttemptStatus.PROCESSING] } },
        data: {
          status: definitelyRejected ? PaymentAttemptStatus.FAILED : PaymentAttemptStatus.PENDING,
          failureReason: definitelyRejected ? error.message : "PROVIDER_RESPONSE_UNCERTAIN",
        },
      });
      if (error instanceof TranzakError && error.message.includes("NOT_CONFIGURED")) return NextResponse.json({ error: "PAYMENT_PROVIDER_NOT_READY" }, { status: 503 });
      return NextResponse.json({ error: "PAYMENT_PROVIDER_UNAVAILABLE" }, { status: 502 });
    }
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    if (error instanceof Error && error.message === "INTENT_NOT_PAYABLE") return NextResponse.json({ error: "INTENT_NOT_PAYABLE" }, { status: 409 });
    if (error instanceof Error && (error.message === "CHECKOUT_IN_PROGRESS" || error.message === "CHECKOUT_METHOD_ALREADY_SELECTED")) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "CHECKOUT_IN_PROGRESS" }, { status: 409 });
    if (error instanceof TranzakError && error.message.includes("NOT_CONFIGURED")) return NextResponse.json({ error: "PAYMENT_PROVIDER_NOT_READY" }, { status: 503 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
