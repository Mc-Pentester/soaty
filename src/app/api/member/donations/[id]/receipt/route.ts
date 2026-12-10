import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NextResponse } from "next/server";
import { DonationStatus } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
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

    const pdf = await PDFDocument.create();
    pdf.setTitle(`Reçu SOATY ${donation.finalReceiptNumber}`);
    pdf.setAuthor("SOATY");
    pdf.setSubject("Confirmation de don validé");
    const page = pdf.addPage([595.28, 841.89]);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const ink = rgb(0.12, 0.20, 0.16);
    const muted = rgb(0.35, 0.42, 0.38);
    page.drawText("SOATY", { x: 56, y: 770, size: 27, font: bold, color: ink });
    page.drawText("RECU OFFICIEL DE DON", { x: 56, y: 730, size: 16, font: bold, color: ink });
    page.drawText(`Numero : ${donation.finalReceiptNumber}`, { x: 56, y: 690, size: 11, font: bold, color: ink });
    page.drawText(`Date d'emission : ${donation.receiptIssuedAt.toLocaleString("fr-HT", { timeZone: "UTC" })} UTC`, { x: 56, y: 668, size: 10, font: regular, color: muted });
    page.drawLine({ start: { x: 56, y: 646 }, end: { x: 539, y: 646 }, thickness: 1, color: rgb(0.82, 0.86, 0.83) });
    const amount = (Number(donation.amountMinor) / 100).toFixed(2);
    const lines = [
      ["Donateur", donation.donor?.name ?? "Don anonyme"],
      ["Campagne", donation.campaign?.title ?? "Fonds general / non affecte"],
      ["Montant recu", `${amount} ${donation.currency}`],
      ["Canal", donation.channel],
      ["Statut", "VALIDE"],
    ];
    let y = 604;
    for (const [label, value] of lines) {
      page.drawText(label, { x: 56, y, size: 10, font: bold, color: muted });
      page.drawText(value.slice(0, 72), { x: 190, y, size: 11, font: regular, color: ink });
      y -= 38;
    }
    page.drawLine({ start: { x: 56, y: y - 8 }, end: { x: 539, y: y - 8 }, thickness: 1, color: rgb(0.82, 0.86, 0.83) });
    page.drawText("Ce document confirme l'enregistrement et la validation du don.", { x: 56, y: y - 42, size: 10, font: regular, color: muted });
    page.drawText("Merci pour votre soutien.", { x: 56, y: y - 62, size: 11, font: bold, color: ink });
    page.drawText("SOATY - Sove Avni Timoun Yo", { x: 56, y: 48, size: 9, font: regular, color: muted });

    const bytes = await pdf.save();
    const safeReceipt = donation.finalReceiptNumber.replace(/[^A-Za-z0-9-]/g, "");
    return new NextResponse(new Uint8Array(bytes), {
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
