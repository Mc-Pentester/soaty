"use client";

import { useState, type FormEvent } from "react";

type Props = { campaignId: string; currency: "HTG" | "USD"; language: "fr" | "ht" | "en" };
const copy = {
  fr: { name: "Votre nom", email: "Adresse e-mail", phone: "Téléphone / WhatsApp", amount: "Montant envisagé", message: "Message (facultatif)", submit: "Envoyer ma demande", contact: "Indiquez au moins un moyen de contact (e-mail ou téléphone).", notice: "Cette demande n’est pas un paiement. L’équipe SOATY vous recontactera pour confirmer les modalités de versement. Aucun reçu de don n’est émis à cette étape.", success: "Votre demande a bien été transmise à l’équipe SOATY.", reference: "Référence de suivi", error: "Impossible d’envoyer la demande. Vérifiez les informations et réessayez.", unavailable: "Cette campagne n’accepte plus de demandes pour le moment." },
  ht: { name: "Non ou", email: "Imèl", phone: "Telefòn / WhatsApp", amount: "Montan ou ta renmen bay", message: "Mesaj (si ou vle)", submit: "Voye demann mwen", contact: "Mete omwen yon fason pou kontakte ou (imèl oswa telefòn).", notice: "Demann sa a pa yon peman. Ekip SOATY a ap kontakte ou pou konfime kijan pou fè kontribisyon an. Nou pap bay resi don nan etap sa a.", success: "Ekip SOATY a resevwa demann ou an.", reference: "Referans swivi", error: "Nou pa kapab voye demann lan. Verifye enfòmasyon yo epi eseye ankò.", unavailable: "Kanpay sa a pa aksepte demann ankò pou kounye a." },
  en: { name: "Your name", email: "Email address", phone: "Phone / WhatsApp", amount: "Intended amount", message: "Message (optional)", submit: "Send contribution request", contact: "Provide at least one contact method (email or phone).", notice: "This request is not a payment. The SOATY team will contact you to confirm how to contribute. No donation receipt is issued at this stage.", success: "Your request has been sent to the SOATY team.", reference: "Tracking reference", error: "We could not send your request. Check the details and try again.", unavailable: "This campaign is no longer accepting requests." }
} as const;

export default function DonationIntentForm({ campaignId, currency, language }: Props) {
  const t = copy[language];
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setReference("");
    try {
      const response = await fetch("/api/public/donation-intents", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, amount, currency, campaignId, message, website }),
      });
      const data = await response.json() as { reference?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? t.error);
      setReference(data.reference ?? ""); setName(""); setEmail(""); setPhone(""); setAmount(""); setMessage(""); setWebsite("");
    } catch { setError(t.error); } finally { setBusy(false); }
  }

  const field = { width: "100%", padding: "11px 12px", border: "1px solid #d8e1d8", borderRadius: 7, font: "inherit", background: "#fff" } as const;
  return <section aria-labelledby="donation-request-title" style={{ background: "#fff", border: "1px solid #e2e8e1", borderRadius: 10, padding: 22 }}>
    <p className="eyebrow">{language === "ht" ? "KONTRIBYE" : language === "en" ? "CONTRIBUTE" : "CONTRIBUER"}</p>
    <h2 id="donation-request-title" style={{ font: "700 22px Manrope, sans-serif", margin: "0 0 8px" }}>{language === "ht" ? "Eksprime entansyon ou" : language === "en" ? "Express your intention to give" : "Exprimer votre intention de contribuer"}</h2>
    <p style={{ color: "#65736b", fontSize: 12, lineHeight: 1.7, margin: "0 0 16px" }}>{t.notice}</p>
    {reference ? <div role="status" style={{ background: "#edf7ef", borderRadius: 8, padding: 14 }}><strong>{t.success}</strong><p style={{ marginBottom: 0 }}>{t.reference} : <b>{reference}</b></p></div> : <form onSubmit={submit} style={{ display: "grid", gap: 11 }}>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.name}<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.email}<input type="email" maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.phone}<input type="tel" maxLength={30} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} style={field}/></label>
      <p style={{ color: "#65736b", fontSize: 11, margin: 0 }}>{t.contact}</p>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.amount} ({currency})<input required type="number" min="1" max="9999999999.99" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.message}<textarea maxLength={500} rows={3} value={message} onChange={e => setMessage(e.target.value)} style={field}/></label>
      <label aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)}/></label>
      {error && <p role="alert" style={{ color: "#9f251d", fontSize: 12 }}>{error}</p>}
      <button disabled={busy} type="submit" style={{ border: 0, borderRadius: 7, padding: "13px 16px", background: "#176b4b", color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>{busy ? "…" : t.submit}</button>
    </form>}
  </section>;
}
