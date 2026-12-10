import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type ReceiptPayload = {
  donationId: string;
  language: "FR" | "HT" | "EN";
  donorName: string;
  amountMinor: string;
  currency: "HTG" | "USD";
  receiptNumber: string;
  issuedAt: string;
  campaignTitle: string | null;
};

const copy = {
  FR: {
    greeting: (name: string) => `Bonjour ${name},`,
    confirmation: "Nous confirmons la réception et la validation de votre don.",
    amount: "Montant reçu",
    campaign: "Campagne",
    receipt: "Numéro du reçu",
    issued: "Date d'émission",
    general: "Don général",
    attached: "Votre reçu officiel est joint à cet e-mail.",
    thanks: "Merci pour votre générosité.",
    pdfTitle: "RECU OFFICIEL DE DON",
    footer: "Ce reçu confirme un don valide par le systeme de paiement SOATY.",
  },
  HT: {
    greeting: (name: string) => `Bonjou ${name},`,
    confirmation: "Nou konfime nou resevwa don ou a epi li valide.",
    amount: "Montan resevwa",
    campaign: "Kanpay",
    receipt: "Nimewo resi",
    issued: "Dat emisyon",
    general: "Don jeneral",
    attached: "Resi ofisyèl ou a tache ak imèl sa a.",
    thanks: "Mèsi anpil pou jenewozite ou.",
    pdfTitle: "RESI OFISYEL POU DON",
    footer: "Resi sa a konfime yon don SOATY valide.",
  },
  EN: {
    greeting: (name: string) => `Hello ${name},`,
    confirmation: "We confirm that your donation has been received and validated.",
    amount: "Amount received",
    campaign: "Campaign",
    receipt: "Receipt number",
    issued: "Issue date",
    general: "General donation",
    attached: "Your official receipt is attached to this email.",
    thanks: "Thank you for your generosity.",
    pdfTitle: "OFFICIAL DONATION RECEIPT",
    footer: "This receipt confirms a donation validated by the SOATY payment system.",
  },
} satisfies Record<ReceiptPayload["language"], {
  greeting: (name: string) => string;
  confirmation: string;
  amount: string;
  campaign: string;
  receipt: string;
  issued: string;
  general: string;
  attached: string;
  thanks: string;
  pdfTitle: string;
  footer: string;
}>;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

function toPdfText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ");
}

function formatAmount(amountMinor: string, currency: "HTG" | "USD") {
  const amount = Number(amountMinor) / 100;
  return new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(amount);
}

async function createReceiptPdf(payload: ReceiptPayload) {
  const t = copy[payload.language];
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("SOATY - Sove Avni Timoun Yo", { x: 48, y: 785, size: 19, font: bold, color: rgb(0.08, 0.32, 0.23) });
  page.drawText(toPdfText(t.pdfTitle), { x: 48, y: 735, size: 15, font: bold });
  const lines = [
    [t.receipt, payload.receiptNumber],
    [payload.language === "HT" ? "Donate" : payload.language === "EN" ? "Donor" : "Donateur", payload.donorName],
    [t.amount, formatAmount(payload.amountMinor, payload.currency)],
    [t.campaign, payload.campaignTitle || t.general],
    [t.issued, new Date(payload.issuedAt).toISOString()],
  ];
  let y = 680;
  for (const [label, value] of lines) {
    page.drawText(toPdfText(label), { x: 48, y, size: 10, font: bold, color: rgb(0.25, 0.3, 0.28) });
    page.drawText(toPdfText(value).slice(0, 90), { x: 190, y, size: 11, font: regular });
    y -= 42;
  }
  page.drawText(toPdfText(t.thanks), { x: 48, y: 390, size: 10, font: bold, color: rgb(0.08, 0.32, 0.23) });
  page.drawText(toPdfText(t.footer), { x: 48, y: 70, size: 8, font: regular });
  return Buffer.from(await pdf.save()).toString("base64");
}

export async function sendDonationReceiptEmail(recipient: string, subject: string, rawPayload: unknown, idempotencyKey: string) {
  const payload = rawPayload as ReceiptPayload;
  if (!payload || typeof payload.donationId !== "string" || typeof payload.receiptNumber !== "string"
    || typeof payload.donorName !== "string" || !/^(HTG|USD)$/.test(payload.currency)
    || !/^(FR|HT|EN)$/.test(payload.language) || !/^\d+$/.test(payload.amountMinor)) {
    throw new Error("INVALID_DONATION_RECEIPT_PAYLOAD");
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("RESEND_NOT_CONFIGURED");

  const t = copy[payload.language];
  const amount = formatAmount(payload.amountMinor, payload.currency);
  const campaign = payload.campaignTitle || t.general;
  const greeting = t.greeting(payload.donorName);
  const safeGreeting = escapeHtml(greeting);
  const safeConfirmation = escapeHtml(t.confirmation);
  const safeAmount = escapeHtml(amount);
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
      text: `${greeting}\n\n${t.confirmation}\n${t.amount}: ${amount}\n${t.campaign}: ${campaign}\n${t.receipt}: ${payload.receiptNumber}\n\n${t.attached}\n${t.thanks}\nSOATY`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#173b59;max-width:600px"><h2 style="color:#176b4b">SOATY</h2><p>${safeGreeting}</p><p>${safeConfirmation}</p><table><tr><td>${escapeHtml(t.amount)}</td><td><strong>${safeAmount}</strong></td></tr><tr><td>${escapeHtml(t.campaign)}</td><td>${safeCampaign}</td></tr><tr><td>${escapeHtml(t.receipt)}</td><td>${safeReceipt}</td></tr></table><p>${escapeHtml(t.attached)}</p><p>${escapeHtml(t.thanks)}<br/>SOATY — Sove Avni Timoun Yo</p></div>`,
      attachments: [{ filename: `SOATY-${payload.receiptNumber}.pdf`, content: pdf }],
    }),
  });
  const body = await response.json().catch(() => null) as { id?: string } | null;
  if (!response.ok || !body?.id) throw new Error("RESEND_DELIVERY_FAILED");
  return body.id;
}
