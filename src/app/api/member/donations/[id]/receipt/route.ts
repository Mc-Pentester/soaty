import { NextResponse } from "next/server";
import { DonationStatus } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { createDonationReceiptPdf } from "@/lib/donation-receipt";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const member = await requireRole(["MEMBER"]);
    const { id } = await context.params;
    // Ownership is enforced in the database query itself, not after loading by ID.
    const donation = await prisma.donation.findFirst({
      where: { id, donor: { is: { email: { equals: member.email, mode: "insensitive" } } } },
      include: { donor: { select: { name: true } }, campaign: { select: { title: true } } },
    });
    if (!donation) return NextResponse.json({ error: "DONATION_NOT_FOUND" }, { status: 404 });
    if (donation.status !== DonationStatus.VALIDATED || !donation.finalReceiptNumber || !donation.receiptIssuedAt) {
      return NextResponse.json({ error: "RECEIPT_NOT_ISSUED" }, { status: 409 });
    }

    const bytes = await createDonationReceiptPdf({
      donationId: donation.id,
      language: "FR",
      donorName: donation.donor?.name ?? "Don anonyme",
      amountMinor: donation.amountMinor.toString(),
      currency: donation.currency,
      receiptNumber: donation.finalReceiptNumber,
      issuedAt: donation.receiptIssuedAt.toISOString(),
      campaignTitle: donation.campaign?.title ?? null,
      channel: donation.channel,
    });
    const safeReceipt = donation.finalReceiptNumber.replace(/[^A-Za-z0-9-]/g, "");
    return new NextResponse(Uint8Array.from(bytes).buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="SOATY-${safeReceipt}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
