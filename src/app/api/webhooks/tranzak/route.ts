import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decimalToMinor, verifyTranzakSignature, webhookSecret } from "@/lib/tranzak";
import { settleTranzakAttempt } from "@/lib/payment-settlement";

export const runtime = "nodejs";
const MAX_WEBHOOK_BYTES = 16384;

async function readLimitedRawBody(request: Request): Promise<string | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number.isFinite(Number(contentLength)) && Number(contentLength) > MAX_WEBHOOK_BYTES) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_WEBHOOK_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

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
  let rawBody: string | null;
  try { rawBody = await readLimitedRawBody(request); }
  catch { return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 }); }
  if (rawBody === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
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
    if (decimalToMinor(input.data.amount) !== attempt.amountMinor || input.data.currency !== attempt.currency) {
      return NextResponse.json({ error: "PAYMENT_DETAILS_MISMATCH" }, { status: 409 });
    }

    const success = input.event === "payment.success";
    if (success && input.data.status !== "completed") return NextResponse.json({ error: "PAYMENT_NOT_COMPLETED" }, { status: 409 });
    if (!success && input.data.status !== "failed") return NextResponse.json({ error: "PAYMENT_NOT_FAILED" }, { status: 409 });

    // Tranzak documents its HMAC-signed payment.success event as the primary confirmation
    // signal. Verify its raw-body signature and all order fields before settlement. The
    // optional GET /payments/{transaction_id} check is also used by the return and
    // reconciliation paths; do not delay webhook acknowledgement on a second API request.
    const settlement = await settleTranzakAttempt({
      reference: attempt.reference,
      transactionId: input.data.transaction_id,
      eventId: input.event + ":" + input.data.transaction_id,
      eventType: input.event,
      status: success ? "completed" : "failed",
    });
    return NextResponse.json(
      settlement.duplicateEvent ? { received: true, duplicate: true } : { received: true },
      { status: 200 },
    );
  } catch {
    // Unexpected unique-constraint errors are real processing failures, not replays.
    return NextResponse.json({ error: "WEBHOOK_PROCESSING_FAILED" }, { status: 500 });
  }
}
