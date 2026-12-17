import { createHmac, timingSafeEqual } from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { drawOrganizationPdfHeader } from "@/lib/organization-document";

export type DonationReceiptPayload = {
  donationId: string;
  language: "FR" | "HT" | "EN";
  donorName: string;
  amountMinor: string;
  currency: "HTG" | "USD";
  receiptNumber: string;
  issuedAt: string;
  campaignTitle: string | null;
  channel?: string;
};

const labels = {
  FR: { title: "RECU OFFICIEL DE DON", number: "Numero", date: "Date d'emission", donor: "Donateur", campaign: "Campagne", amount: "Montant recu", channel: "Canal", status: "Statut", valid: "VALIDE", general: "Fonds general / non affecte", footer: "Ce document confirme l'enregistrement et la validation du don.", thanks: "Merci pour votre soutien." },
  HT: { title: "RESI OFISYEL POU DON", number: "Nimewo", date: "Dat emisyon", donor: "Donate", campaign: "Kanpay", amount: "Montan resevwa", channel: "Kanal", status: "Estati", valid: "VALIDE", general: "Fon jeneral / san afektasyon", footer: "Dokiman sa a konfime don an anrejistre epi valide.", thanks: "Mesi anpil pou sipò ou." },
  EN: { title: "OFFICIAL DONATION RECEIPT", number: "Number", date: "Issue date", donor: "Donor", campaign: "Campaign", amount: "Amount received", channel: "Channel", status: "Status", valid: "VALIDATED", general: "General fund / unallocated", footer: "This document confirms the donation was recorded and validated.", thanks: "Thank you for your support." },
} as const;

function safePdfText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ").slice(0, 100);
}

export async function createDonationReceiptPdf(payload: DonationReceiptPayload): Promise<Uint8Array> {
  if (!/^(HTG|USD)$/.test(payload.currency) || !/^(FR|HT|EN)$/.test(payload.language)
    || !/^\d+$/.test(payload.amountMinor) || !payload.receiptNumber || !payload.issuedAt) {
    throw new Error("INVALID_DONATION_RECEIPT_PAYLOAD");
  }
  const t = labels[payload.language];
  const pdf = await PDFDocument.create();
  pdf.setTitle(`SOATY ${t.title} ${payload.receiptNumber}`);
  pdf.setAuthor("SOATY - Sove Avni Timoun Yo");
  pdf.setSubject("Confirmation de don valide");
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.32, 0.23);
  const muted = rgb(0.35, 0.42, 0.38);
  const contentStartY = drawOrganizationPdfHeader(page, regular, bold, safePdfText(t.title));
  const amount = new Intl.NumberFormat(payload.language === "EN" ? "en-US" : payload.language === "HT" ? "ht-HT" : "fr-HT", { style: "currency", currency: payload.currency }).format(Number(payload.amountMinor) / 100);
  const date = new Intl.DateTimeFormat(payload.language === "EN" ? "en-US" : payload.language === "HT" ? "ht-HT" : "fr-HT", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(new Date(payload.issuedAt)) + " UTC";
  const lines = [
    [t.number, payload.receiptNumber], [t.donor, payload.donorName || "Anonyme"],
    [t.amount, amount], [t.campaign, payload.campaignTitle || t.general],
    [t.date, date], [t.channel, payload.channel || "ONLINE"], [t.status, t.valid],
  ];
  let y = contentStartY;
  for (const [label, value] of lines) {
    page.drawText(safePdfText(label), { x: 48, y, size: 10, font: bold, color: muted });
    page.drawText(safePdfText(value), { x: 190, y, size: 11, font: regular, color: ink });
    y -= 38;
  }
  page.drawText(safePdfText(t.thanks), { x: 48, y: Math.max(350, y - 20), size: 11, font: bold, color: ink });
  page.drawText(safePdfText(t.footer), { x: 48, y: 70, size: 8, font: regular, color: muted });
  page.drawText("SOATY — Sove Avni Timoun Yo", { x: 48, y: 48, size: 8, font: regular, color: muted });
  return pdf.save();
}

function receiptSecret() {
  const secret = process.env.DONATION_RECEIPT_ACCESS_SECRET;
  if (!secret || secret.length < 32) throw new Error("DONATION_RECEIPT_ACCESS_SECRET_NOT_CONFIGURED");
  return secret;
}

export const DONATION_RECEIPT_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const DONATION_RECEIPT_TOKEN_CLOCK_SKEW_SECONDS = 60;

function signDonationReceiptAccessToken(donationId: string, receiptNumber: string, issuedAt: number) {
  return createHmac("sha256", receiptSecret())
    .update(`v1.${donationId}.${receiptNumber}.${issuedAt}`)
    .digest("base64url");
}

export function createDonationReceiptAccessToken(donationId: string, receiptNumber: string) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const signature = signDonationReceiptAccessToken(donationId, receiptNumber, issuedAt);
  return `v1.${issuedAt}.${signature}`;
}

export function verifyDonationReceiptAccessToken(donationId: string, receiptNumber: string, token: string) {
  const match = /^v1\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return false;

  const issuedAt = Number(match[1]);
  const now = Math.floor(Date.now() / 1000);
  const age = now - issuedAt;
  if (!Number.isSafeInteger(issuedAt)
    || age < -DONATION_RECEIPT_TOKEN_CLOCK_SKEW_SECONDS
    || age > DONATION_RECEIPT_TOKEN_TTL_SECONDS) return false;

  const expected = Buffer.from(signDonationReceiptAccessToken(donationId, receiptNumber, issuedAt));
  const supplied = Buffer.from(match[2]);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
