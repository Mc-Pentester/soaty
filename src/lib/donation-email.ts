import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type ReceiptPayload = {
  donationId: string;
  donorName: string;
  amountMinor: string;
  currency: "HTG" | "USD";
  receiptNumber: string;
  issuedAt: string;
  campaignTitle: string | null;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

function formatAmount(amountMinor: string, currency: "HTG" | "USD") {
  const amount = Number(amountMinor) / 100;
  return new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(amount);
}

function toPdfText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ");
}

async function createReceiptPdf(payload: ReceiptPayload) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("SOATY - Sove Avni Timoun Yo", { x: 48, y: 785, size: 19, font: bold, color: rgb(0.08, 0.32, 0.23) });
  page.drawText("RECU OFFICIEL DE DON", { x: 48, y: 735, size: 15, font: bold });
  const lines = [
    ["Numero du recu", payload.receiptNumber],
    ["Donateur", payload.donorName],
    ["Montant recu", formatAmount(payload.amountMinor, payload.currency)],
    ["Campagne", payload.campaignTitle || "Don général"],
    ["Date emission", new Date(payload.issuedAt).toISOString()],
  ];
  let y = 680;
  for (const [label, value] of lines) {
    page.drawText(label, { x: 48, y, size: 10, font: bold, color: rgb(0.25, 0.3, 0.28) });
    page.drawText(toPdfText(value).slice(0, 90), { x: 190, y, size: 11, font: regular });
    y -= 42;
  }
  page.drawText("Votre contribution aide SOATY a soutenir l'avenir des enfants.", { x: 48, y: 390, size: 10, font: regular });
  page.drawText("Merci pour votre generosite.", { x: 48, y: 370, size: 10, font: bold, color: rgb(0.08, 0.32, 0.23) });
  page.drawText("Ce recu confirme un don valide par le systeme de paiement SOATY.", { x: 48, y: 70, size: 8, font: regular, color: rgb(0.4, 0.4, 0.4) });
  return Buffer.from(await pdf.save()).toString("base64");
}

export async function sendDonationReceiptEmail(recipient: string, subject: string, rawPayload: unknown, idempotencyKey: string) {
  const payload = rawPayload as ReceiptPayload;
  if (!payload || typeof payload.donationId !== "string" || typeof payload.receiptNumber !== "string"
    || typeof payload.donorName !== "string" || !/^(HTG|USD)$/.test(payload.currency)
    || !/^\d+$/.test(payload.amountMinor)) {
    throw new Error("INVALID_DONATION_RECEIPT_PAYLOAD");
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("RESEND_NOT_CONFIGURED");

  const amount = formatAmount(payload.amountMinor, payload.currency);
  const campaign = payload.campaignTitle || "Don général";
  const safeName = escapeHtml(payload.donorName);
  const safeCampaign = escapeHtml(campaign);
  const safeReceipt = escapeHtml(payload.receiptNumber);
  const pdf = await createReceiptPdf(payload);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `soaty-receipt-${idempotencyKey}` },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      from,
      to: [recipient],
      subject,
      text: `Bonjour ${payload.donorName},\n\nNous confirmons la réception de votre don de ${amount}.\nCampagne : ${campaign}\nReçu : ${payload.receiptNumber}\n\nVotre reçu officiel est joint à cet e-mail. Merci pour votre générosité.\nSOATY`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#173b59;max-width:600px"><h2 style="color:#176b4b">SOATY</h2><p>Bonjour ${safeName},</p><p>Nous confirmons la réception et la validation de votre don.</p><table><tr><td>Montant</td><td><strong>${escapeHtml(amount)}</strong></td></tr><tr><td>Campagne</td><td>${safeCampaign}</td></tr><tr><td>Reçu</td><td>${safeReceipt}</td></tr></table><p>Votre reçu officiel est joint à cet e-mail.</p><p>Merci pour votre générosité.<br/>SOATY — Sove Avni Timoun Yo</p></div>`,
      attachments: [{ filename: `SOATY-${payload.receiptNumber}.pdf`, content: pdf }],
    }),
  });
  const body = await response.json().catch(() => null) as { id?: string } | null;
  if (!response.ok || !body?.id) throw new Error("RESEND_DELIVERY_FAILED");
  return body.id;
}
