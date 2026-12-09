import { timingSafeEqual } from "node:crypto";
import { PaymentAttemptStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { retrieveTranzakPayment, retrieveTranzakPaymentByReference, verifyTranzakPayment, TranzakError } from "@/lib/tranzak";
import { settleTranzakAttempt } from "@/lib/payment-settlement";

export const runtime = "nodejs";

function authorized(request: Request) {
  const secret = process.env.PAYMENT_RECONCILIATION_SECRET;
  const supplied = request.headers.get("authorization") || "";
  if (!secret || secret.length < 32 || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const cutoff = new Date(Date.now() - 15 * 60 * 1000);
  const attempts = await prisma.paymentAttempt.findMany({
    where: { provider: "TRANZAK", status: { in: [PaymentAttemptStatus.PENDING, PaymentAttemptStatus.PROCESSING] }, createdAt: { lte: cutoff } },
    orderBy: { createdAt: "asc" }, take: 50,
    select: { reference: true, providerTransactionId: true, amountMinor: true, currency: true },
  });
  let completed = 0;
  let failed = 0;
  let deferred = 0;
  for (const attempt of attempts) {
    try {
      const payment = attempt.providerTransactionId
        ? await retrieveTranzakPayment(attempt.providerTransactionId)
        : await retrieveTranzakPaymentByReference(attempt.reference);
      const transactionId = payment.transactionId;
      if (payment.reference !== attempt.reference || payment.amountMinor !== attempt.amountMinor || payment.currency !== attempt.currency) {
        deferred++; continue;
      }
      // GET reads Tranzak's stored snapshot. POST /verify asks the mobile-money
      // provider for the latest result, which is essential when a webhook was missed.
      const status = await verifyTranzakPayment(transactionId);
      if (status === "completed" || status === "failed") {
        await settleTranzakAttempt({
          reference: attempt.reference, transactionId,
          eventId: "reconcile:" + transactionId + ":" + status,
          eventType: "payment.reconciled", status,
        });
        if (status === "completed") completed++;
        else failed++;
      } else deferred++;
    } catch (error) {
      // A 404 lookup is not sufficient proof that a timed-out create request
      // never produced a payment. Keep the attempt pending and retry later:
      // Tranzak references are not unique/idempotent and a premature retry
      // could create a second charge if the first payment becomes visible late.
      if (error instanceof TranzakError && error.message === "TRANZAK_REQUEST_FAILED_404" && !attempt.providerTransactionId) {
        deferred++;
      } else deferred++;
    }
  }
  await prisma.$executeRaw`DELETE FROM "RateLimitBucket" WHERE "resetAt" < ${new Date(Date.now() - 24 * 60 * 60 * 1000)}`;
  return NextResponse.json({ checked: attempts.length, completed, failed, deferred });
}
