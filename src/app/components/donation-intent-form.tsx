"use client";

import { useState, type FormEvent } from "react";

type CampaignOption = { id: string; title: string; targetCurrency: "HTG" | "USD" };
type Props = { campaignId?: string; initialCampaignId?: string; currency?: "HTG" | "USD"; campaigns?: CampaignOption[]; language: "fr" | "ht" | "en" };
type PaymentMethod = "MONCASH" | "NATCASH";
const copy = {
  fr: { name: "Votre nom", email: "Adresse e-mail", phone: "Téléphone / WhatsApp", amount: "Montant envisagé", message: "Message (facultatif)", submit: "Envoyer ma demande", contact: "Indiquez au moins un moyen de contact (e-mail ou téléphone).", notice: "Cette demande n’est pas un paiement. L’équipe SOATY vous recontactera pour confirmer les modalités de versement. Aucun reçu de don n’est émis à cette étape.", success: "Votre demande a bien été transmise à l’équipe SOATY.", reference: "Référence de suivi", error: "Impossible d’envoyer la demande. Vérifiez les informations et réessayez.", payMoncash: "Payer avec MonCash", payNatcash: "Payer avec NatCash", paymentError: "Le paiement n’a pas pu être lancé. Votre demande reste enregistrée.", providerNotReady: "Le compte marchand SOATY n’est pas encore activé en production. Aucun paiement n’a été lancé.", walletUnavailable: "MonCash et NatCash sont disponibles uniquement pour les contributions en HTG. Votre demande USD ne déclenche aucun paiement en ligne.", campaign: "Campagne", purpose: "Affectation", general: "Don général — soutenir SOATY", campaignPurpose: "Contribuer à une campagne", individual: "Parrainage individuel d’un enfant", currency: "Devise", redirecting: "Connexion sécurisée au prestataire…" },
  ht: { name: "Non ou", email: "Imèl", phone: "Telefòn / WhatsApp", amount: "Montan ou ta renmen bay", message: "Mesaj (si ou vle)", submit: "Voye demann mwen", contact: "Mete omwen yon fason pou kontakte ou (imèl oswa telefòn).", notice: "Demann sa a pa yon peman. Ekip SOATY a ap kontakte ou pou konfime kijan pou fè kontribisyon an. Nou pap bay resi don nan etap sa a.", success: "Ekip SOATY a resevwa demann ou an.", reference: "Referans swivi", error: "Nou pa kapab voye demann lan. Verifye enfòmasyon yo epi eseye ankò.", payMoncash: "Peye ak MonCash", payNatcash: "Peye ak NatCash", paymentError: "Nou pa t kapab kòmanse peman an. Demann ou an toujou anrejistre.", providerNotReady: "Kont machann SOATY a poko aktive pou peman reyèl. Pa gen peman ki te kòmanse.", walletUnavailable: "MonCash ak NatCash disponib sèlman pou kontribisyon an goud. Demann USD ou a pa lanse okenn peman sou entènèt.", campaign: "Kanpay", purpose: "Afektasyon", general: "Don jeneral — soutni SOATY", campaignPurpose: "Kontribye nan yon kanpay", individual: "Parennaj endividyèl yon timoun", currency: "Lajan", redirecting: "Koneksyon an sekirite ak founisè a…"},
  en: { name: "Your name", email: "Email address", phone: "Phone / WhatsApp", amount: "Intended amount", message: "Message (optional)", submit: "Send contribution request", contact: "Provide at least one contact method (email or phone).", notice: "This request is not a payment. The SOATY team will contact you to confirm how to contribute. No donation receipt is issued at this stage.", success: "Your request has been sent to the SOATY team.", reference: "Tracking reference", error: "We could not send your request. Check the details and try again.", payMoncash: "Pay with MonCash", payNatcash: "Pay with NatCash", paymentError: "We could not start the payment. Your request is still recorded.", providerNotReady: "The SOATY merchant account is not enabled for live payments yet. No payment was started.", walletUnavailable: "MonCash and NatCash are available only for HTG contributions. Your USD request does not start an online payment.", campaign: "Campaign", purpose: "Allocation", general: "General donation — support SOATY", campaignPurpose: "Contribute to a campaign", individual: "Individual child sponsorship", currency: "Currency", redirecting: "Connecting securely to the payment provider…"}
} as const;

export default function DonationIntentForm({ campaignId, initialCampaignId, currency, campaigns, language }: Props) {
  const t = copy[language];
  const availableCampaigns = campaigns ?? [];
  const initialSelectedCampaign = initialCampaignId ?? campaignId ?? "";
  const [purpose, setPurpose] = useState<"GENERAL" | "CAMPAIGN" | "INDIVIDUAL_SPONSORSHIP">(initialSelectedCampaign ? "CAMPAIGN" : "GENERAL");
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialSelectedCampaign);
  const [selectedCurrency, setSelectedCurrency] = useState<"HTG" | "USD">(currency ?? availableCampaigns.find(item => item.id === (initialCampaignId ?? campaignId))?.targetCurrency ?? "HTG");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState<PaymentMethod | "">("");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [paymentError, setPaymentError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setReference("");
    try {
      const response = await fetch("/api/public/donation-intents", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, amount, currency: selectedCurrency, purpose, campaignId: purpose === "CAMPAIGN" ? selectedCampaignId : "", message, language: language.toUpperCase(), website }),
      });
      const data = await response.json() as { reference?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? t.error);
      setReference(data.reference ?? ""); setName(""); setEmail(""); setPhone(""); setAmount(""); setMessage(""); setWebsite("");
    } catch { setError(t.error); } finally { setBusy(false); }
  }

  async function startPayment(method: PaymentMethod) {
    if (!reference) return;
    setCheckoutBusy(method); setPaymentError("");
    try {
      const response = await fetch("/api/public/payment-checkouts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, method }),
      });
      const data = await response.json() as { paymentUrl?: string; error?: string };
      if (!response.ok || !data.paymentUrl) {
        if (data.error === "PAYMENT_PROVIDER_NOT_READY") throw new Error(t.providerNotReady);
        throw new Error(t.paymentError);
      }
      const destination = new URL(data.paymentUrl);
      if (destination.protocol !== "https:") throw new Error(t.paymentError);
      window.location.assign(destination.toString());
    } catch (cause) {
      setPaymentError(cause instanceof Error ? cause.message : t.paymentError);
      setCheckoutBusy("");
    }
  }

  const field = { width: "100%", padding: "11px 12px", border: "1px solid #d8e1d8", borderRadius: 7, font: "inherit", background: "#fff" } as const;
  return <section aria-labelledby="donation-request-title" style={{ background: "#fff", border: "1px solid #e2e8e1", borderRadius: 10, padding: 22 }}>
    <p className="eyebrow">{language === "ht" ? "KONTRIBYE" : language === "en" ? "CONTRIBUTE" : "CONTRIBUER"}</p>
    <h2 id="donation-request-title" style={{ font: "700 22px Manrope, sans-serif", margin: "0 0 8px" }}>{language === "ht" ? "Eksprime entansyon ou" : language === "en" ? "Express your intention to give" : "Exprimer votre intention de contribuer"}</h2>
    <p style={{ color: "#65736b", fontSize: 12, lineHeight: 1.7, margin: "0 0 16px" }}>{t.notice}</p>
    {reference ? <div role="status" style={{ background: "#edf7ef", borderRadius: 8, padding: 14 }}>
      <strong>{t.success}</strong><p style={{ marginBottom: 12 }}>{t.reference} : <b>{reference}</b></p>
      {selectedCurrency === "HTG" ? <div style={{ display: "grid", gap: 8 }}>
        <button disabled={!!checkoutBusy} onClick={() => void startPayment("MONCASH")} style={{ ...field, background: "#176b4b", color: "white", fontWeight: 700, cursor: checkoutBusy ? "wait" : "pointer" }}>{checkoutBusy === "MONCASH" ? t.redirecting : t.payMoncash}</button>
        <button disabled={!!checkoutBusy} onClick={() => void startPayment("NATCASH")} style={{ ...field, background: "#fff", color: "#176b4b", fontWeight: 700, cursor: checkoutBusy ? "wait" : "pointer" }}>{checkoutBusy === "NATCASH" ? t.redirecting : t.payNatcash}</button>
      </div> : <p>{t.walletUnavailable}</p>}
      {paymentError && <p role="alert" style={{ color: "#9f251d", fontSize: 12 }}>{paymentError}</p>}
    </div> : <form onSubmit={submit} style={{ display: "grid", gap: 11 }}>
      {campaigns ? <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.purpose}<select value={purpose} onChange={event => { const next = event.target.value as typeof purpose; setPurpose(next); if (next !== "CAMPAIGN") setSelectedCampaignId(""); }} style={field}><option value="GENERAL">{t.general}</option><option value="CAMPAIGN">{t.campaignPurpose}</option><option value="INDIVIDUAL_SPONSORSHIP">{t.individual}</option></select></label> : null}
      {campaigns && purpose === "CAMPAIGN" ? <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.campaign}<select required value={selectedCampaignId} onChange={event => { const id = event.target.value; setSelectedCampaignId(id); const selected = availableCampaigns.find(item => item.id === id); if (selected) setSelectedCurrency(selected.targetCurrency); }} style={field}><option value="">—</option>{availableCampaigns.map(item => <option key={item.id} value={item.id}>{item.title} ({item.targetCurrency})</option>)}</select></label> : null}
      {campaigns && (purpose !== "CAMPAIGN" || !selectedCampaignId) ? <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.currency}<select value={selectedCurrency} onChange={event => setSelectedCurrency(event.target.value as "HTG" | "USD")} style={field}><option value="HTG">HTG</option><option value="USD">USD</option></select></label> : null}
      {purpose === "INDIVIDUAL_SPONSORSHIP" && <p style={{ fontSize: 12, color: "#65736b", margin: 0 }}>{language === "en" ? "SOATY will assign your contribution privately to an already registered child after review. No child's identity or profile is published." : language === "ht" ? "SOATY ap afekte kontribisyon an an prive ak yon timoun ki deja nan rejis la apre verifikasyon. Nou pa pibliye idantite timoun nan." : "SOATY affectera cette contribution en privé à un enfant déjà inscrit après vérification. Aucune identité ni fiche d’enfant n’est publiée."}</p>}
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.name}<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.email}<input type="email" maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.phone}<input type="tel" maxLength={30} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} style={field}/></label>
      <p style={{ color: "#65736b", fontSize: 11, margin: 0 }}>{t.contact}</p>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.amount} ({selectedCurrency})<input required type="number" min="1" max="9999999999.99" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>{t.message}<textarea maxLength={500} rows={3} value={message} onChange={e => setMessage(e.target.value)} style={field}/></label>
      <label aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }}>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)}/></label>
      {error && <p role="alert" style={{ color: "#9f251d", fontSize: 12 }}>{error}</p>}
      <button disabled={busy} type="submit" style={{ border: 0, borderRadius: 7, padding: "13px 16px", background: "#176b4b", color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>{busy ? "…" : t.submit}</button>
    </form>}
  </section>;
}
