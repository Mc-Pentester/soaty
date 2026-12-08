import { randomUUID } from "node:crypto";
import { PaymentAttemptStatus, PaymentMethod } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createTranzakPayment, TranzakError, webhookSecret } from "@/lib/tranzak";

export const runtime = "nodejs";

const schema = z.object({
  reference: z.string().min(10).max(80),
  method: z.nativeEnum(PaymentMethod),
});

export async function POST(request: Request) {
  const rate = await enforceRateLimit(request, "public-payment-checkout", 3, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  }

  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 4096) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    const intent = await prisma.donationIntent.findUnique({
      where: { reference: input.reference },
      include: { campaign: { select: { active: true, targetCurrency: true, startsAt: true, endsAt: true } } },
    });
    if (!intent || intent.status === "PAID" || intent.status === "CLOSED") {
      return NextResponse.json({ error: "INTENT_NOT_PAYABLE" }, { status: 409 });
    }
    if (intent.currency !== "HTG") return NextResponse.json({ error: "ONLINE_WALLET_CURRENCY_NOT_SUPPORTED" }, { status: 400 });
    if (intent.campaign && (!intent.campaign.active || intent.campaign.targetCurrency !== "HTG"
      || (intent.campaign.startsAt && intent.campaign.startsAt > new Date())
      || (intent.campaign.endsAt && intent.campaign.endsAt < new Date()))) {
      return NextResponse.json({ error: "CAMPAIGN_UNAVAILABLE" }, { status: 409 });
    }

    const existing = await prisma.paymentAttempt.findFirst({
      where: { donationIntentId: intent.id, status: { in: [PaymentAttemptStatus.PENDING, PaymentAttemptStatus.PROCESSING] }, paymentUrl: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { paymentUrl: true, reference: true },
    });
    if (existing?.paymentUrl) return NextResponse.json({ paymentUrl: existing.paymentUrl, reference: existing.reference });

    // Refuse to start a charge unless both live API and webhook credentials are present.\n    webhookSecret();\n    const reference = "SOATY-PAY-" + randomUUID().replaceAll("-", "").toUpperCase();
    const attempt = await prisma.paymentAttempt.create({
      data: {
        reference, provider: "TRANZAK", paymentMethod: input.method,
        amountMinor: intent.amountMinor, currency: intent.currency, donationIntentId: intent.id,
      },
    });

    try {
      const payment = await createTranzakPayment({
        amountMinor: intent.amountMinor,
        currency: "HTG",
        method: input.method,
        customerName: intent.name,
        customerEmail: intent.email,
        customerPhone: intent.phone,
        reference,
        intentId: intent.id,
      });
      await prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          providerTransactionId: payment.transactionId,
          providerAmountMinor: payment.amountMinor,
          providerCurrency: payment.currency,
          paymentUrl: payment.paymentUrl,
          status: PaymentAttemptStatus.PROCESSING,
        },
      });
      return NextResponse.json({ paymentUrl: payment.paymentUrl, reference }, { status: 201 });
    } catch (error) {
      await prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: PaymentAttemptStatus.FAILED, failureReason: error instanceof TranzakError ? error.message : "PROVIDER_UNAVAILABLE" },
      });
      if (error instanceof TranzakError && error.message.includes("NOT_CONFIGURED")) {
        return NextResponse.json({ error: "PAYMENT_PROVIDER_NOT_READY" }, { status: 503 });
      }
      return NextResponse.json({ error: "PAYMENT_PROVIDER_UNAVAILABLE" }, { status: 502 });
    }
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
