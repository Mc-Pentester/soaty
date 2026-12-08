import { createHmac } from "node:crypto";
import { DonationChannel, DonationIntentStatus, DonationStatus, PaymentAttemptStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decimalToMinor, retrieveTranzakPayment, TranzakError, verifyTranzakSignature, webhookSecret } from "@/lib/tranzak";

export const runtime = "nodejs";

const eventSchema = z.object({
  event: z.enum(["payment.success", "payment.failed"]),
  data: z.object({
    transaction_id: z.string().min(1).max(100),
    amount: z.string().or(z.number()),
    currency: z.enum(["HTG", "USD"]),
    status: z.string(),
    reference: z.string().min(1).max(100),
  }),
});

function finalReceiptNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return "SOATY-" + date + "-" + randomToken();
}
function randomToken() {
  return createHmac("sha256", process.env.NEXTAUTH_SECRET || "missing")
    .update(crypto.randomUUID()).digest("hex").slice(0, 10).toUpperCase();
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 16384) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  const signature = request.headers.get("x-tranzak-signature") || "";
  try {
    if (!verifyTranzakSignature(rawBody, signature, webhookSecret())) {
      return NextResponse.json({ error: "INVALID_SIGNATURE" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "WEBHOOK_NOT_CONFIGURED" }, { status: 503 });
  }

  let input: z.infer<typeof eventSchema>;
  try { input = eventSchema.parse(JSON.parse(rawBody)); }
  catch { return NextResponse.json({ error: "INVALID_EVENT" }, { status: 400 }); }

  const headerEvent = request.headers.get("x-tranzak-event");
  if (headerEvent && headerEvent !== input.event) return NextResponse.json({ error: "EVENT_HEADER_MISMATCH" }, { status: 400 });

  try {
    const attempt = await prisma.paymentAttempt.findUnique({ where: { reference: input.data.reference }, include: { donationIntent: true } });
    if (!attempt || attempt.provider !== "TRANZAK") return NextResponse.json({ received: true }, { status: 200 });

    const verified = await retrieveTranzakPayment(input.data.transaction_id);
    const eventAmount = decimalToMinor(input.data.amount);
    if (verified.transactionId !== input.data.transaction_id
      || verified.reference !== attempt.reference
      || input.data.reference !== attempt.reference
      || verified.amountMinor !== attempt.amountMinor
      || eventAmount !== attempt.amountMinor
      || verified.currency !== attempt.currency
      || input.data.currency !== attempt.currency) {
      return NextResponse.json({ error: "PAYMENT_DETAILS_MISMATCH" }, { status: 409 });
    }

    const isSuccess = input.event === "payment.success";
    if (isSuccess && (verified.status !== "completed" || input.data.status !== "completed")) {
      return NextResponse.json({ error: "PAYMENT_NOT_COMPLETED" }, { status: 409 });
    }
    if (!isSuccess && verified.status !== "failed") {
      return NextResponse.json({ error: "PAYMENT_NOT_FAILED" }, { status: 409 });
    }

    const eventId = input.event + ":" + input.data.transaction_id;
    await prisma.$transaction(async tx => {
      await tx.providerWebhookEvent.create({
        data: { id: eventId, provider: "TRANZAK", eventType: input.event, transactionId: input.data.transaction_id },
      });

      const current = await tx.paymentAttempt.findUnique({ where: { id: attempt.id } });
      if (!current) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
      if (isSuccess && current.status !== PaymentAttemptStatus.COMPLETED) {
        const donor = await tx.donor.create({
          data: { name: attempt.donationIntent.name, email: attempt.donationIntent.email, phone: attempt.donationIntent.phone },
        });
        const validatedAt = new Date();
        const receipt = finalReceiptNumber();
        const donation = await tx.donation.create({
          data: {
            receiptNumber: "SOATY-ONLINE-" + attempt.reference,
            finalReceiptNumber: receipt,
            receiptIssuedAt: validatedAt,
            donorId: donor.id,
            campaignId: attempt.donationIntent.campaignId,
            amountMinor: attempt.amountMinor,
            currency: attempt.currency,
            channel: DonationChannel.MOBILE_MONEY,
            status: DonationStatus.VALIDATED,
            paymentAttemptId: attempt.id,
            validatedAt,
          },
        });
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: PaymentAttemptStatus.COMPLETED, providerTransactionId: input.data.transaction_id, completedAt: validatedAt },
        });
        await tx.donationIntent.update({ where: { id: attempt.donationIntentId }, data: { status: DonationIntentStatus.PAID } });
        await tx.auditLog.create({
          data: { action: "CREATE", entityType: "Donation", entityId: donation.id, donationId: donation.id,
            after: { status: "VALIDATED", finalReceiptNumber: receipt, provider: "TRANZAK", providerTransactionId: input.data.transaction_id, amountMinor: attempt.amountMinor.toString(), currency: attempt.currency } },
        });
        await tx.auditLog.create({
          data: { action: "UPDATE", entityType: "PaymentAttempt", entityId: attempt.id,
            before: { status: current.status }, after: { status: "COMPLETED", provider: "TRANZAK" } },
        });
        await tx.auditLog.create({
          data: { action: "UPDATE", entityType: "DonationIntent", entityId: attempt.donationIntentId,
            before: { status: attempt.donationIntent.status }, after: { status: "PAID" } },
        });
      } else if (!isSuccess && current.status !== PaymentAttemptStatus.COMPLETED) {
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: PaymentAttemptStatus.FAILED, failureReason: "PROVIDER_PAYMENT_FAILED" },
        });
        await tx.auditLog.create({
          data: { action: "UPDATE", entityType: "PaymentAttempt", entityId: attempt.id,
            before: { status: current.status }, after: { status: "FAILED" } },
        });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
    }
    if (error instanceof TranzakError) return NextResponse.json({ error: "PROVIDER_VERIFICATION_UNAVAILABLE" }, { status: 503 });
    return NextResponse.json({ error: "WEBHOOK_PROCESSING_FAILED" }, { status: 500 });
  }
}
