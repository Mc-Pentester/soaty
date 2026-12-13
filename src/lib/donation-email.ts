import { createDonationReceiptPdf, type DonationReceiptPayload } from "@/lib/donation-receipt";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

const copy = {
  FR: { greeting: (name: string) => `Bonjour ${name},`, confirmation: "Nous confirmons la réception et la validation de votre don.", amount: "Montant reçu", campaign: "Campagne", receipt: "Numéro du reçu", attached: "Votre reçu officiel est joint à cet e-mail.", thanks: "Merci pour votre générosité.", general: "Don général" },
  HT: { greeting: (name: string) => `Bonjou ${name},`, confirmation: "Nou konfime nou resevwa don ou a epi li valide.", amount: "Montan resevwa", campaign: "Kanpay", receipt: "Nimewo resi", attached: "Resi ofisyèl ou a tache ak imèl sa a.", thanks: "Mèsi anpil pou jenewozite ou.", general: "Don jeneral" },
  EN: { greeting: (name: string) => `Hello ${name},`, confirmation: "We confirm that your donation has been received and validated.", amount: "Amount received", campaign: "Campaign", receipt: "Receipt number", attached: "Your official receipt is attached to this email.", thanks: "Thank you for your generosity.", general: "General donation" },
} satisfies Record<DonationReceiptPayload["language"], { greeting: (name: string) => string; confirmation: string; amount: string; campaign: string; receipt: string; attached: string; thanks: string; general: string }>;

export async function sendDonationReceiptEmail(recipient: string, subject: string, rawPayload: unknown, idempotencyKey: string) {
  const payload = rawPayload as DonationReceiptPayload;
  if (!payload || typeof payload.donationId !== "string" || typeof payload.receiptNumber !== "string"
    || typeof payload.donorName !== "string" || !/^(HTG|USD)$/.test(payload.currency)
    || !/^(FR|HT|EN)$/.test(payload.language) || !/^\d+$/.test(payload.amountMinor)
    || typeof payload.issuedAt !== "string") throw new Error("INVALID_DONATION_RECEIPT_PAYLOAD");
  const apiKey = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("RESEND_NOT_CONFIGURED");
  const t = copy[payload.language];
  const amount = new Intl.NumberFormat(payload.language === "EN" ? "en-US" : payload.language === "HT" ? "ht-HT" : "fr-HT", { style: "currency", currency: payload.currency }).format(Number(payload.amountMinor) / 100);
  const campaign = payload.campaignTitle || t.general;
  const pdf = await createDonationReceiptPdf(payload);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `soaty-receipt-${idempotencyKey}` },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      from, to: [recipient], subject,
      text: `${t.greeting(payload.donorName)}\n\n${t.confirmation}\n${t.amount}: ${amount}\n${t.campaign}: ${campaign}\n${t.receipt}: ${payload.receiptNumber}\n\n${t.attached}\n${t.thanks}\nSOATY`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#173b59;max-width:600px"><h2 style="color:#176b4b">SOATY</h2><p>${escapeHtml(t.greeting(payload.donorName))}</p><p>${escapeHtml(t.confirmation)}</p><table><tr><td>${escapeHtml(t.amount)}</td><td><strong>${escapeHtml(amount)}</strong></td></tr><tr><td>${escapeHtml(t.campaign)}</td><td>${escapeHtml(campaign)}</td></tr><tr><td>${escapeHtml(t.receipt)}</td><td>${escapeHtml(payload.receiptNumber)}</td></tr></table><p>${escapeHtml(t.attached)}</p><p>${escapeHtml(t.thanks)}<br/>SOATY — Sove Avni Timoun Yo</p></div>`,
      attachments: [{ filename: `SOATY-${payload.receiptNumber}.pdf`, content: Buffer.from(pdf).toString("base64") }],
    }),
  });
  const body = await response.json().catch(() => null) as { id?: string } | null;
  if (!response.ok || !body?.id) throw new Error("RESEND_DELIVERY_FAILED");
  return body.id;
}
