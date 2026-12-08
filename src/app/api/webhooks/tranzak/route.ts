import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decimalToMinor, retrieveTranzakPayment, TranzakError, verifyTranzakSignature, webhookSecret } from "@/lib/tranzak";
import { settleTranzakAttempt } from "@/lib/payment-settlement";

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

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 16384) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  try {
    if (!verifyTranzakSignature(rawBody, request.headers.get("x-tranzak-signature") || "", webhookSecret())) {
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
    const attempt = await prisma.paymentAttempt.findUnique({ where: { reference: input.data.reference } });
    if (!attempt || attempt.provider !== "TRANZAK") return NextResponse.json({ received: true }, { status: 200 });
    const verified = await retrieveTranzakPayment(input.data.transaction_id);
    if (verified.transactionId !== input.data.transaction_id || verified.reference !== attempt.reference
      || verified.amountMinor !== attempt.amountMinor || decimalToMinor(input.data.amount) !== attempt.amountMinor
      || verified.currency !== attempt.currency || input.data.currency !== attempt.currency) {
      return NextResponse.json({ error: "PAYMENT_DETAILS_MISMATCH" }, { status: 409 });
    }

    const success = input.event === "payment.success";
    if (success && (verified.status !== "completed" || input.data.status !== "completed")) {
      return NextResponse.json({ error: "PAYMENT_NOT_COMPLETED" }, { status: 409 });
    }
    if (!success && verified.status !== "failed") return NextResponse.json({ error: "PAYMENT_NOT_FAILED" }, { status: 409 });

    await settleTranzakAttempt({
      reference: attempt.reference,
      transactionId: input.data.transaction_id,
      eventId: input.event + ":" + input.data.transaction_id,
      eventType: input.event,
      status: success ? "completed" : "failed",
    });
    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
    }
    if (error instanceof TranzakError) return NextResponse.json({ error: "PROVIDER_VERIFICATION_UNAVAILABLE" }, { status: 503 });
    return NextResponse.json({ error: "WEBHOOK_PROCESSING_FAILED" }, { status: 500 });
  }
}
