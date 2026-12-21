"use client";

import { useState, type FormEvent } from "react";

type CampaignOption = { id: string; title: string; targetCurrency: "HTG" | "USD" };
type Props = { campaigns: CampaignOption[]; initialCampaignId?: string; lang: "fr" | "ht" | "en" };

const messages = {
  fr: { title: "Votre don fait la différence", intro: "Choisissez une campagne, soutenez la mission générale ou parrainez un enfant.", purpose: "Affectation du don", general: "Don général — soutenir SOATY", campaignPurpose: "Contribuer à une campagne", individual: "Parrainage individuel d’un enfant", amount: "Montant", currency: "Devise", name: "Nom complet", email: "Adresse e-mail", phone: "Téléphone", contact: "E-mail ou téléphone requis", message: "Message (facultatif)", submit: "Envoyer mon intention de don", privacy: "Vos coordonnées servent uniquement au suivi de votre demande.", pending: "Votre demande a bien été enregistrée. Notre équipe vous contactera pour confirmer les modalités de contribution. Aucun paiement n’a été effectué.", ref: "Référence de votre demande", error: "Le service ne peut pas traiter votre demande pour le moment. Réessayez plus tard.", invalid: "Certaines informations sont invalides. Vérifiez les champs et réessayez.", campaignUnavailable: "Cette campagne n’est plus disponible. Choisissez une autre campagne.", rateLimited: "Trop de demandes. Attendez quelques minutes avant de réessayer.", conflict: "Votre demande n’a pas pu être confirmée en raison d’un conflit. Vérifiez avant de la soumettre à nouveau.", required: "Veuillez renseigner un e-mail ou un téléphone.", notice: "Les paiements en ligne ne sont pas encore activés. Ce formulaire enregistre une intention de don, pas un paiement." },
  ht: { title: "Don ou fè diferans lan", intro: "Chwazi yon kanpay, soutni misyon SOATY oswa fè parennaj yon timoun.", purpose: "Kote pou afekte don an", general: "Don jeneral — soutni SOATY", campaignPurpose: "Kontribye nan yon kanpay", individual: "Parennaj endividyèl yon timoun", amount: "Montan", currency: "Lajan", name: "Non konplè", email: "Adrès imèl", phone: "Telefòn", contact: "Imèl oswa telefòn obligatwa", message: "Mesaj (opsyonèl)", submit: "Voye demann don mwen", privacy: "N ap itilize enfòmasyon ou sèlman pou suiv demann sa a.", pending: "Nou anrejistre demann ou an. Ekip nou an ap kontakte w pou konfime fason pou kontribye. Pa gen okenn peman ki fèt.", ref: "Referans demann ou an", error: "Sèvis la pa kapab trete demann lan kounye a. Eseye ankò pita.", invalid: "Gen enfòmasyon ki pa valab. Verifye chan yo epi eseye ankò.", campaignUnavailable: "Kanpay sa a pa disponib ankò. Chwazi yon lòt kanpay.", rateLimited: "Twòp demann. Tanpri tann kèk minit anvan ou eseye ankò.", conflict: "Nou pa t kapab konfime demann ou an akoz yon konfli. Verifye anvan ou voye l ankò.", required: "Tanpri bay yon imèl oswa yon nimewo telefòn.", notice: "Peman sou entènèt poko aktive. Fòm sa a anrejistre yon demann don, se pa yon peman." },
  en: { title: "Your donation makes a difference", intro: "Choose a campaign, support SOATY’s mission, or sponsor a child.", purpose: "Donation allocation", general: "General donation — support SOATY", campaignPurpose: "Contribute to a campaign", individual: "Individual child sponsorship", amount: "Amount", currency: "Currency", name: "Full name", email: "Email address", phone: "Phone", contact: "Email or phone is required", message: "Message (optional)", submit: "Submit donation pledge", privacy: "Your details are used only to follow up on this request.", pending: "Your request has been recorded. Our team will contact you to confirm contribution options. No payment has been made.", ref: "Your request reference", error: "The service cannot process your request right now. Please try again later.", invalid: "Some information is invalid. Check the fields and try again.", campaignUnavailable: "This campaign is no longer available. Choose another campaign.", rateLimited: "Too many requests. Please wait a few minutes before trying again.", conflict: "Your request could not be confirmed because of a conflict. Check before submitting again.", required: "Please provide an email address or phone number.", notice: "Online payments are not enabled yet. This form records a donation pledge, not a payment." }
} as const;

export default function DonationForm({ campaigns, initialCampaignId, lang }: Props) {
  const t = messages[lang];
  const initialCampaign = campaigns.find((campaign) => campaign.id === initialCampaignId);
  const [purpose, setPurpose] = useState<"GENERAL" | "CAMPAIGN" | "INDIVIDUAL_SPONSORSHIP">(initialCampaign ? "CAMPAIGN" : "GENERAL");
  const [campaignId, setCampaignId] = useState(initialCampaign?.id ?? "");
  const [currency, setCurrency] = useState<"HTG" | "USD">(initialCampaign?.targetCurrency ?? "HTG");
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.trim() && !phone.trim()) { setError(t.required); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/public/donation-intents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, amount, currency, purpose, campaignId: purpose === "CAMPAIGN" ? campaignId : "", message, website }),
      });
      const data = await response.json();
      if (!response.ok) {
        const message = data.error === "RATE_LIMITED" ? t.rateLimited
          : data.error === "RATE_LIMIT_UNAVAILABLE" ? t.error
          : data.error === "VALIDATION_ERROR" ? t.invalid
          : data.error === "CAMPAIGN_UNAVAILABLE" ? t.campaignUnavailable
          : data.error === "REQUEST_CONFLICT" ? t.conflict : t.error;
        setError(message);
        return;
      }
      setReference(data.reference ?? "");
      setAmount(""); setMessage("");
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (reference) return <section className="donation-success" role="status"><span aria-hidden="true">✓</span><h2>{t.pending}</h2><p>{t.ref} : <strong>{reference}</strong></p><button type="button" onClick={() => setReference("")}>OK</button></section>;

  return <form className="donation-form" onSubmit={submit}>
    <label>{t.purpose}<select value={purpose} onChange={(event) => { const value = event.target.value as typeof purpose; setPurpose(value); if (value !== "CAMPAIGN") setCampaignId(""); }}>
      <option value="GENERAL">{t.general}</option><option value="CAMPAIGN">{t.campaignPurpose}</option><option value="INDIVIDUAL_SPONSORSHIP">{t.individual}</option>
    </select></label>
    {purpose === "CAMPAIGN" && <label>{lang === "en" ? "Campaign" : lang === "ht" ? "Kanpay" : "Campagne"}
      <select required value={campaignId} onChange={(event) => { const value = event.target.value; setCampaignId(value); const selected = campaigns.find((campaign) => campaign.id === value); if (selected) setCurrency(selected.targetCurrency); }}>
        <option value="">—</option>
        {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title} ({campaign.targetCurrency})</option>)}
      </select>
    </label>
    <div className="donation-form-row">
      <label>{t.amount}<input required inputMode="decimal" minLength={1} maxLength={13} pattern="[0-9]{1,10}([.][0-9]{1,2})?" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="100.00" /></label>
      <label>{t.currency}<select value={currency} disabled={Boolean(campaignId)} onChange={(event) => setCurrency(event.target.value as "HTG" | "USD")}><option value="HTG">HTG</option><option value="USD">USD</option></select></label>
    </div>
    <label>{t.name}<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></label>
    <div className="donation-form-row">
      <label>{t.email}<input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
      <label>{t.phone}<input type="tel" minLength={7} maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" /></label>
    </div>
    <label>{t.message}<textarea rows={3} maxLength={500} value={message} onChange={(event) => setMessage(event.target.value)} /></label>
    <label className="donation-honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
    {error && <p className="donation-error" role="alert">{error}</p>}
    <button type="submit" disabled={busy}>{busy ? (lang === "en" ? "Sending…" : lang === "ht" ? "Ap voye…" : "Envoi…") : t.submit} <span>→</span></button>
    <p className="donation-privacy">{t.privacy} {purpose === "INDIVIDUAL_SPONSORSHIP" ? (lang === "en" ? "SOATY will privately assign the contribution to an existing beneficiary after review. No child's identity or profile is published." : lang === "ht" ? "SOATY ap afekte kontribisyon an an prive ak yon timoun ki deja nan rejis la apre verifikasyon. Nou pa pibliye idantite oswa pwofil timoun nan." : "SOATY affectera cette contribution en privé à un bénéficiaire déjà inscrit après vérification. Aucune identité ni fiche d’enfant n’est publiée.") : ""}</p>
  </form>;
}
