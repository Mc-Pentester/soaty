import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const rate = await enforceRateLimit(request, "public-payment-status", 12, 5 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  } catch {
    return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
  }
  const reference = new URL(request.url).searchParams.get("reference");
  if (!reference || reference.length > 80) return NextResponse.json({ error: "INVALID_REFERENCE" }, { status: 400 });
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { reference },
    select: { status: true, reference: true, failureReason: true, donation: { select: { finalReceiptNumber: true, receiptIssuedAt: true } } },
  });
  if (!attempt) return NextResponse.json({ error: "PAYMENT_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({
    status: attempt.status, reference: attempt.reference,
    receiptNumber: attempt.donation?.finalReceiptNumber ?? null,
    receiptIssuedAt: attempt.donation?.receiptIssuedAt ?? null,
    requiresManualRefund: attempt.failureReason === "DUPLICATE_PAYMENT_REQUIRES_REFUND",
  }, { headers: { "Cache-Control": "no-store, private" } });
}
