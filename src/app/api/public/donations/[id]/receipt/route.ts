import { NextResponse } from "next/server";
import { DonationStatus } from "@prisma/client";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createDonationReceiptPdf, verifyDonationReceiptAccessToken } from "@/lib/donation-receipt";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const rate = await enforceRateLimit(request, "public-donation-receipt", 8, 5 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  } catch { return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 }); }
  const { id } = await context.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const donation = await prisma.donation.findUnique({ where: { id }, include: { donor: { select: { name: true } }, campaign: { select: { title: true } }, paymentAttempt: { include: { donationIntent: { select: { language: true } } } } } });
  if (!donation || donation.status !== DonationStatus.VALIDATED || !donation.finalReceiptNumber || !donation.receiptIssuedAt) return NextResponse.json({ error: "RECEIPT_NOT_FOUND" }, { status: 404 });
  try {
    if (!verifyDonationReceiptAccessToken(donation.id, donation.finalReceiptNumber, token)) return NextResponse.json({ error: "INVALID_RECEIPT_ACCESS" }, { status: 403 });
    const bytes = await createDonationReceiptPdf({
      donationId: donation.id, language: donation.paymentAttempt?.donationIntent.language ?? "FR",
      donorName: donation.donor?.name ?? "Don anonyme", amountMinor: donation.amountMinor.toString(),
      currency: donation.currency, receiptNumber: donation.finalReceiptNumber, issuedAt: donation.receiptIssuedAt.toISOString(),
      campaignTitle: donation.campaign?.title ?? null, channel: donation.channel,
    });
    // Copy into an ArrayBuffer-backed view accepted by the Web Response BodyInit types.
    const body = Uint8Array.from(bytes).buffer;
    return new NextResponse(body, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="SOATY-${donation.finalReceiptNumber}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" } });
  } catch { return NextResponse.json({ error: "RECEIPT_ACCESS_UNAVAILABLE" }, { status: 503 }); }
}
