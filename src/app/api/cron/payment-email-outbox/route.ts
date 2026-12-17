import { timingSafeEqual } from "node:crypto";
import { EmailOutboxStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendDonationReceiptEmail } from "@/lib/donation-email";

export const runtime = "nodejs";

type ClaimedEmail = { id: string; recipient: string; subject: string; payload: unknown; attempts: number };

function authorized(request: Request) {
  const secret = process.env.PAYMENT_EMAIL_OUTBOX_SECRET;
  const supplied = request.headers.get("authorization") || "";
  if (!secret || secret.length < 32 || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7));
  return actual.length === expected.length && timingSafeEqual(expected, actual);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const claimed = await prisma.$transaction(async tx => tx.$queryRaw<ClaimedEmail[]>`
    WITH candidates AS (
      SELECT "id" FROM "EmailOutbox"
      WHERE ("status" = 'PENDING' AND "nextAttemptAt" <= timezone('UTC', CURRENT_TIMESTAMP))
         OR ("status" = 'PROCESSING' AND "lockedUntil" <= timezone('UTC', CURRENT_TIMESTAMP))
      ORDER BY "createdAt" ASC LIMIT 20 FOR UPDATE SKIP LOCKED
    )
    UPDATE "EmailOutbox" AS outbox
    SET "status" = 'PROCESSING', "attempts" = outbox."attempts" + 1,
        "lockedUntil" = timezone('UTC', CURRENT_TIMESTAMP) + INTERVAL '2 minutes',
        "updatedAt" = timezone('UTC', CURRENT_TIMESTAMP)
    FROM candidates WHERE outbox."id" = candidates."id"
    RETURNING outbox."id", outbox."recipient", outbox."subject", outbox."payload", outbox."attempts"
  `);
  let sent = 0, deferred = 0, permanentlyFailed = 0;
  for (const email of claimed) {
    try {
      const providerMessageId = await sendDonationReceiptEmail(email.recipient, email.subject, email.payload, email.id);
      await prisma.emailOutbox.updateMany({ where: { id: email.id, status: EmailOutboxStatus.PROCESSING },
        data: { status: EmailOutboxStatus.SENT, sentAt: new Date(), lockedUntil: null, providerMessageId, lastError: null } });
      sent++;
    } catch (error) {
      const terminal = email.attempts >= 8;
      const delayMs = Math.min(6 * 60 * 60 * 1000, 30_000 * 2 ** Math.min(email.attempts - 1, 10));
      await prisma.emailOutbox.updateMany({ where: { id: email.id, status: EmailOutboxStatus.PROCESSING },
        data: { status: terminal ? EmailOutboxStatus.FAILED : EmailOutboxStatus.PENDING,
          nextAttemptAt: new Date(Date.now() + delayMs), lockedUntil: null,
          lastError: error instanceof Error ? error.message.slice(0, 120) : "EMAIL_DELIVERY_FAILED" } });
      if (terminal) permanentlyFailed++; else deferred++;
    }
  }
  return NextResponse.json({ claimed: claimed.length, sent, deferred, permanentlyFailed });
}