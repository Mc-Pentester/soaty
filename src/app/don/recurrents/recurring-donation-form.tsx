"use client";

import { useState, type FormEvent } from "react";

type Campaign = { id: string; title: string; targetCurrency: "HTG" | "USD" };
type Language = "fr" | "ht" | "en";

const copy = {
  fr: {
    purpose: "Type de soutien", general: "Soutenir la mission générale", program: "Parrainer un programme", individual: "Parrainer un enfant (affectation confidentielle par SOATY)",
    campaign: "Programme", amount: "Montant par échéance", currency: "Devise", frequency: "Fréquence",
    monthly: "Chaque mois", quarterly: "Tous les 3 mois", yearly: "Chaque année",
    name: "Nom complet", email: "Adresse e-mail", phone: "Téléphone / WhatsApp",
    consent: "J’accepte d’être contacté(e) au sujet de cet engagement récurrent et comprends qu’aucun paiement automatique n’est déclenché par cette demande.",
    submit: "Enregistrer mon engagement", contact: "Un e-mail ou un téléphone est requis.",
    success: "Votre engagement a été enregistré.", noCharge: "Aucun paiement n’a été effectué. Cet engagement n’autorise pas un prélèvement automatique. SOATY vous contactera pour organiser chaque contribution réelle.",
    reference: "Référence", due: "Première échéance à organiser", error: "Impossible d’enregistrer votre engagement. Vérifiez les informations et réessayez.",
    required: "Veuillez fournir un e-mail ou un téléphone.", notice: "Vous pouvez demander une pause ou l’annulation de votre engagement en contactant SOATY.",
    privacy: "Pour un parrainage individuel, SOATY associera votre engagement à un enfant déjà inscrit après vérification. Aucun profil ni renseignement personnel d’enfant n’est publié."
  },
  ht: {
    purpose: "Kalite sipò", general: "Soutni misyon jeneral la", program: "Fè parennaj yon pwogram", individual: "Fè parennaj yon timoun (SOATY ap fè afektasyon an an prive)",
    campaign: "Pwogram", amount: "Montan pou chak peryòd", currency: "Lajan", frequency: "Frekans",
    monthly: "Chak mwa", quarterly: "Chak 3 mwa", yearly: "Chak ane",
    name: "Non konplè", email: "Adrès imèl", phone: "Telefòn / WhatsApp",
    consent: "Mwen dakò pou SOATY kontakte m konsènan angajman sa a, epi mwen konprann demann sa a pa lanse okenn peman otomatik.",
    submit: "Anrejistre angajman mwen", contact: "Bay yon imèl oswa yon nimewo telefòn.",
    success: "Nou anrejistre angajman ou an.", noCharge: "Pa gen okenn peman ki fèt. Angajman sa a pa otorize retrè otomatik. SOATY ap kontakte w pou òganize chak kontribisyon reyèl.",
    reference: "Referans", due: "Premye dat pou òganize kontribisyon an", error: "Nou pa kapab anrejistre angajman an. Verifye enfòmasyon yo epi eseye ankò.",
    required: "Tanpri bay yon imèl oswa yon nimewo telefòn.", notice: "Ou ka mande pou kanpe oswa anile angajman ou an lè w kontakte SOATY.",
    privacy: "Pou parennaj endividyèl, SOATY ap asosye angajman ou an ak yon timoun ki deja nan rejis la apre verifikasyon. Nou pa pibliye pwofil oswa enfòmasyon pèsonèl timoun yo."
  },
  en: {
    purpose: "Type of support", general: "Support the general mission", program: "Sponsor a program", individual: "Sponsor a child (SOATY assigns privately)",
    campaign: "Program", amount: "Amount per installment", currency: "Currency", frequency: "Frequency",
    monthly: "Monthly", quarterly: "Every 3 months", yearly: "Yearly",
    name: "Full name", email: "Email address", phone: "Phone / WhatsApp",
    consent: "I agree to be contacted about this recurring commitment and understand that this request does not trigger an automatic payment.",
    submit: "Record my commitment", contact: "An email address or phone number is required.",
    success: "Your commitment has been recorded.", noCharge: "No payment has been made. This commitment does not authorize automatic charges. SOATY will contact you to arrange each real contribution.",
    reference: "Reference", due: "First installment to arrange", error: "We could not record your commitment. Check the details and try again.",
    required: "Please provide an email address or phone number.", notice: "You can request a pause or cancellation by contacting SOATY.",
    privacy: "For individual sponsorship, SOATY will privately assign your commitment to an already registered child after review. No child profile or personal details are published."
  }
} as const;

const field = { width: "100%", padding: "11px 12px", border: "1px solid #d8e1d8", borderRadius: 7, font: "inherit", background: "#fff" } as const;

export default function RecurringDonationForm({ campaigns, language }: { campaigns: Campaign[]; language: Language }) {
  const t = copy[language];
  const [purpose, setPurpose] = useState<"GENERAL" | "PROGRAM_SPONSORSHIP" | "INDIVIDUAL_SPONSORSHIP">("GENERAL");
  const [campaignId, setCampaignId] = useState("");
  const [currency, setCurrency] = useState<"HTG" | "USD">("HTG");
  const [frequency, setFrequency] = useState<"MONTHLY" | "QUARTERLY" | "YEARLY">("MONTHLY");
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ reference: string; nextDueAt: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.trim() && !phone.trim()) { setError(t.required); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/public/recurring-donations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, amount, currency, frequency, purpose,
          campaignId: purpose === "PROGRAM_SPONSORSHIP" ? campaignId : "", language: language.toUpperCase(), consent, website }),
      });
      const data = await response.json() as { reference?: string; nextDueAt?: string; error?: string };
      if (!response.ok || !data.reference || !data.nextDueAt) throw new Error(data.error ?? "REQUEST_FAILED");
      setResult({ reference: data.reference, nextDueAt: data.nextDueAt });
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (result) return <section role="status" style={{ background: "#edf7ef", padding: 18, borderRadius: 10 }}>
    <h2>{t.success}</h2><p>{t.noCharge}</p><p>{t.reference} : <strong>{result.reference}</strong></p>
    <p>{t.due} : <strong>{new Date(result.nextDueAt).toLocaleDateString(language === "en" ? "en-US" : language === "ht" ? "ht-HT" : "fr-HT")}</strong></p>
  </section>;

  return <form onSubmit={submit} style={{ display: "grid", gap: 12, background: "white", padding: 22, border: "1px solid #e2e8e1", borderRadius: 10 }}>
    <label style={{ display: "grid", gap: 5 }}>{t.purpose}
      <select value={purpose} onChange={event => { setPurpose(event.target.value as typeof purpose); setCampaignId(""); }} style={field}>
        <option value="GENERAL">{t.general}</option><option value="PROGRAM_SPONSORSHIP">{t.program}</option><option value="INDIVIDUAL_SPONSORSHIP">{t.individual}</option>
      </select>
    </label>
    {purpose === "PROGRAM_SPONSORSHIP" && <label style={{ display: "grid", gap: 5 }}>{t.campaign}
      <select required value={campaignId} onChange={event => { const id = event.target.value; setCampaignId(id); const selected = campaigns.find(item => item.id === id); if (selected) setCurrency(selected.targetCurrency); }} style={field}>
        <option value="">—</option>{campaigns.map(item => <option key={item.id} value={item.id}>{item.title} ({item.targetCurrency})</option>)}
      </select>
    </label>}
    {!(purpose === "PROGRAM_SPONSORSHIP" && campaignId) && <label style={{ display: "grid", gap: 5 }}>{t.currency}
      <select value={currency} onChange={event => setCurrency(event.target.value as "HTG" | "USD")} style={field}><option value="HTG">HTG</option><option value="USD">USD</option></select>
    </label>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
      <label style={{ display: "grid", gap: 5 }}>{t.amount}<input required inputMode="decimal" pattern="[0-9]{1,10}([.][0-9]{1,2})?" maxLength={13} value={amount} onChange={event => setAmount(event.target.value)} placeholder="100.00" style={field}/></label>
      <label style={{ display: "grid", gap: 5 }}>{t.frequency}<select value={frequency} onChange={event => setFrequency(event.target.value as typeof frequency)} style={field}>
        <option value="MONTHLY">{t.monthly}</option><option value="QUARTERLY">{t.quarterly}</option><option value="YEARLY">{t.yearly}</option>
      </select></label>
    </div>
    <label style={{ display: "grid", gap: 5 }}>{t.name}<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={event => setName(event.target.value)} style={field}/></label>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
      <label style={{ display: "grid", gap: 5 }}>{t.email}<input type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} style={field}/></label>
      <label style={{ display: "grid", gap: 5 }}>{t.phone}<input type="tel" minLength={7} maxLength={30} autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} style={field}/></label>
    </div>
    <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} required style={{ marginTop: 4 }}/><span>{t.consent}</span></label>
    <label style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }} aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={event => setWebsite(event.target.value)}/></label>
    <p style={{ color: "#65736b", fontSize: 12, margin: 0 }}>{t.contact} {t.privacy} {t.notice}</p>
    {error && <p role="alert" style={{ color: "#9f251d" }}>{error}</p>}
    <button type="submit" disabled={busy} style={{ padding: 13, border: 0, borderRadius: 8, background: "#176b4b", color: "white", fontWeight: 700 }}>{busy ? "…" : t.submit}</button>
  </form>;
}
