import { NextResponse } from "next/server";
import { DonationStatus } from "@prisma/client";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { createDonationReceiptPdf } from "@/lib/donation-receipt";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("donations:read");
    const { id } = await context.params;
    const donation = await prisma.donation.findUnique({ where: { id }, include: { donor: { select: { name: true } }, campaign: { select: { title: true } }, paymentAttempt: { include: { donationIntent: { select: { language: true } } } } } });
    if (!donation) return NextResponse.json({ error: "DONATION_NOT_FOUND" }, { status: 404 });
    if (donation.status !== DonationStatus.VALIDATED || !donation.finalReceiptNumber || !donation.receiptIssuedAt) return NextResponse.json({ error: "RECEIPT_NOT_ISSUED" }, { status: 409 });
    const bytes = await createDonationReceiptPdf({
      donationId: donation.id, language: donation.paymentAttempt?.donationIntent.language ?? "FR",
      donorName: donation.donor?.name ?? "Don anonyme", amountMinor: donation.amountMinor.toString(),
      currency: donation.currency, receiptNumber: donation.finalReceiptNumber, issuedAt: donation.receiptIssuedAt.toISOString(),
      campaignTitle: donation.campaign?.title ?? null, channel: donation.channel,
    });
    // Copy into an ArrayBuffer-backed view accepted by the Web Response BodyInit types.
    const body = Uint8Array.from(bytes).buffer;
    return new NextResponse(body, { status:  200, headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="SOATY-${donation.finalReceiptNumber}.pdf"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    }});
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: error instanceof Error && error.message === "DONATION_RECEIPT_ACCESS_SECRET_NOT_CONFIGURED" ? error.message : "INTERNAL_ERROR" }, { status: 500 });
  }
}
