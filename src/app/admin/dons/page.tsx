"use client";

import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";

type Donation = { id: string; receiptNumber: string; finalReceiptNumber: string | null; receiptIssuedAt: string | null; amountMinor: string; currency: "HTG" | "USD"; purpose: "GENERAL" | "CAMPAIGN" | "PROGRAM_SPONSORSHIP" | "INDIVIDUAL_SPONSORSHIP"; channel: string; status: "PENDING" | "VALIDATED" | "CANCELLED"; createdAt: string; validatedAt: string | null; donor: { id: string; name: string } | null; campaign: { id: string; title: string } | null };
type Donor = { id: string; name: string };
type Campaign = { id: string; title: string; targetCurrency: "HTG" | "USD" };
type Payload = { donations: Donation[]; page: number; total: number; totalPages: number; permissions: { canCreate: boolean; canValidate: boolean } };
const inputStyle = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function DonationsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [rows, setRows] = useState<Donation[]>([]); const [donors, setDonors] = useState<Donor[]>([]); const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [page, setPage] = useState(1); const [total, setTotal] = useState(0); const [totalPages, setTotalPages] = useState(1);
  const [canCreate, setCanCreate] = useState(false); const [canValidate, setCanValidate] = useState(false);
  const [donorId, setDonorId] = useState(""); const [campaignId, setCampaignId] = useState(""); const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"HTG" | "USD">("HTG"); const [purpose, setPurpose] = useState<"GENERAL" | "INDIVIDUAL_SPONSORSHIP">("GENERAL"); const [channel, setChannel] = useState("FIELD");
  const [searchInput, setSearchInput] = useState(""); const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); const [currencyFilter, setCurrencyFilter] = useState(""); const [channelFilter, setChannelFilter] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const load = useCallback(async (target: number) => {
    const params = new URLSearchParams({ page: String(target) });
    if (search) params.set("q", search);
    if (statusFilter) params.set("status", statusFilter);
    if (currencyFilter) params.set("currency", currencyFilter);
    if (channelFilter) params.set("channel", channelFilter);
    const response = await fetch("/api/internal/donations?" + params.toString(), { cache: "no-store" });
    const data = await response.json() as Payload & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Chargement des dons impossible.");
    setRows(data.donations); setPage(data.page); setTotal(data.total); setTotalPages(data.totalPages); setCanCreate(data.permissions.canCreate); setCanValidate(data.permissions.canValidate);
  }, [search, statusFilter, currencyFilter, channelFilter]);
  useEffect(() => { let active = true; void load(page).catch(e => { if (active) setError(e instanceof Error ? e.message : "Erreur réseau."); }); return () => { active = false; }; }, [load, page]);
  useEffect(() => {
    void Promise.all([
      fetch("/api/internal/donors").then(r => r.ok ? r.json() : null),
      fetch("/api/internal/campaigns").then(r => r.ok ? r.json() : null),
    ]).then(([d, c]) => { if (d?.donors) setDonors(d.donors); if (c?.campaigns) setCampaigns(c.campaigns.filter((x: Campaign) => x.targetCurrency === currency)); }).catch(() => undefined);
  }, [currency]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/donations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ donorId: donorId || null, campaignId: campaignId || null, amount, currency, purpose, channel }) });
      const data = await response.json() as { donation?: Donation; error?: string };
      if (!response.ok) throw new Error(data.error === "CURRENCY_MISMATCH" ? t("La devise du don doit correspondre à celle de la campagne.") : data.error === "CAMPAIGN_UNAVAILABLE" ? t("Cette campagne n'est pas publiée ou n'est plus active.") : data.error ?? "Création impossible.");
      setMessage("Don enregistré. Reçu provisoire : " + data.donation?.receiptNumber + ". En attente de validation par la trésorerie.");
      setAmount(""); setDonorId(""); setCampaignId(""); setPurpose("GENERAL"); setPage(1); await load(1);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  async function validate(id: string) {
    setBusy(true); setError(""); setMessage("");
    try { const response = await fetch("/api/internal/donations", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "VALIDATE" }) }); const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Validation impossible."); setMessage(t("Don validé. Le reçu définitif est maintenant disponible au téléchargement.")); await load(page);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  async function downloadReceipt(donation: Donation) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/internal/donations/${encodeURIComponent(donation.id)}/receipt`, { cache: "no-store" });
      if (!response.ok) { const data = await response.json() as { error?: string }; throw new Error(data.error ?? "Téléchargement du reçu impossible."); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `SOATY-${donation.finalReceiptNumber ?? "recu"}.pdf`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      setMessage("Téléchargement du reçu lancé.");
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center", flexWrap: "wrap" }}><div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a><h1 style={{ fontSize: 34, margin: "12px 0 4px" }}>{t("Gestion des dons")}</h1><p style={{ color: "var(--muted)" }}>{t("Saisie des collectes et validation indépendante par la trésorerie.")}</p></div><button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={inputStyle}>{t("Déconnexion")}</button></header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}{error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    {canCreate && <section style={{ marginTop: 24, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}><h2 style={{ marginTop: 0 }}>{t("Enregistrer un don")}</h2><form onSubmit={create} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
      <label style={{ display: "grid", gap: 6 }}>{t("Montant")}<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={inputStyle} /></label>
      <label style={{ display: "grid", gap: 6 }}>{t("Affectation du don")}<select value={purpose} onChange={e => { const value = e.target.value as typeof purpose; setPurpose(value); if (value === "INDIVIDUAL_SPONSORSHIP") setCampaignId(""); }} style={inputStyle}><option value="GENERAL">{t("Don général")}</option><option value="INDIVIDUAL_SPONSORSHIP">{t("Parrainage individuel d’un enfant")}</option></select></label>
      <label style={{ display: "grid", gap: 6 }}>{t("Devise")}<select value={currency} onChange={e => { setCurrency(e.target.value as "HTG" | "USD"); setCampaignId(""); }} style={inputStyle}><option value="HTG">{t("HTG — Gourde")}</option><option value="USD">{t("USD — Dollar US")}</option></select></label>
      <label style={{ display: "grid", gap: 6 }}>{t("Donateur (facultatif)")}<select value={donorId} onChange={e => setDonorId(e.target.value)} style={inputStyle}><option value="">{t("Don anonyme / non renseigné")}</option>{donors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label style={{ display: "grid", gap: 6 }}>{t("Campagne (facultatif)")}<select disabled={purpose === "INDIVIDUAL_SPONSORSHIP"} value={campaignId} onChange={e => setCampaignId(e.target.value)} style={inputStyle}><option value="">{t("Fonds général / non affecté")}</option>{campaigns.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label style={{ display: "grid", gap: 6 }}>{t("Canal")}<select value={channel} onChange={e => setChannel(e.target.value)} style={inputStyle}><option value="FIELD">{t("Collecte sur le terrain")}</option><option value="ONLINE">{t("En ligne")}</option><option value="BANK_TRANSFER">{t("Virement bancaire")}</option><option value="MOBILE_MONEY">{t("Monnaie mobile")}</option></select></label>
      <div style={{ display: "flex", alignItems: "end" }}><button disabled={busy} type="submit" style={{ ...inputStyle, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "En cours…" : "Enregistrer le don"}</button></div>
    </form><p style={{ color: "var(--muted)", fontSize: 12 }}>{t("Chaque saisie crée un reçu provisoire. Le reçu PDF définitif est émis uniquement après validation par l'administrateur ou le trésorier.")}</p></section>}
    <section style={{ marginTop: 28 }}><h2>Registre des dons ({total})</h2>
      <form onSubmit={e => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10, marginBottom: 14, padding: 14, background: "white", border: "1px solid #e2eae4", borderRadius: 10 }}>
        <label style={{ display: "grid", gap: 5 }}>{t("Recherche")}<input aria-label="Rechercher un don" placeholder="Reçu, donateur, campagne" value={searchInput} onChange={e => setSearchInput(e.target.value)} style={inputStyle} /></label>
        <label style={{ display: "grid", gap: 5 }}>{t("Statut")}<select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} style={inputStyle}><option value="">Tous les statuts</option><option value="PENDING">{t("En attente")}</option><option value="VALIDATED">{t("Validés")}</option><option value="CANCELLED">{t("Annulés")}</option></select></label>
        <label style={{ display: "grid", gap: 5 }}>{t("Devise")}<select value={currencyFilter} onChange={e => { setCurrencyFilter(e.target.value); setPage(1); }} style={inputStyle}><option value="">{t("Toutes les devises")}</option><option value="HTG">HTG</option><option value="USD">USD</option></select></label>
        <label style={{ display: "grid", gap: 5 }}>{t("Canal")}<select value={channelFilter} onChange={e => { setChannelFilter(e.target.value); setPage(1); }} style={inputStyle}><option value="">Tous les canaux</option><option value="FIELD">Terrain</option><option value="ONLINE">{t("En ligne")}</option><option value="BANK_TRANSFER">{t("Virement bancaire")}</option><option value="MOBILE_MONEY">{t("Monnaie mobile")}</option></select></label>
        <div style={{ display: "flex", alignItems: "end", gap: 8 }}><button type="submit" style={{ ...inputStyle, background: "var(--brand)", color: "white", border: 0 }}>{t("Rechercher")}</button><button type="button" onClick={() => { setSearchInput(""); setSearch(""); setStatusFilter(""); setCurrencyFilter(""); setChannelFilter(""); setPage(1); }} style={inputStyle}>{t("Effacer")}</button></div>
      </form>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}><table style={{ width: "100%", minWidth: 980, borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Reçu"), t("Date"), t("Donateur"), t("Affectation"), t("Campagne"), t("Montant"), t("Canal"), t("Statut"), t("Actions")].map(x => <th key={x} style={{ padding: 12, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
      {rows.map(d => <tr key={d.id}><td style={{ padding: 12 }}>{d.finalReceiptNumber ?? d.receiptNumber}</td><td style={{ padding: 12 }}>{new Date(d.createdAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td><td style={{ padding: 12 }}>{d.donor?.name ?? t("Anonyme")}</td><td style={{ padding: 12 }}>{d.purpose === "INDIVIDUAL_SPONSORSHIP" ? t("Parrainage individuel d’un enfant") : d.purpose === "CAMPAIGN" || d.purpose === "PROGRAM_SPONSORSHIP" ? t("Campagne") : t("Don général")}</td><td style={{ padding: 12 }}>{d.campaign?.title ?? t("Fonds général")}</td><td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(d.amountMinor, d.currency)}</td><td style={{ padding: 12 }}>{d.channel}</td><td style={{ padding: 12 }}>{d.status === "PENDING" ? t("En attente") : d.status === "VALIDATED" ? "Validé" : "Annulé"}</td><td style={{ padding: 12, whiteSpace: "nowrap" }}>{d.status === "PENDING" && canValidate ? <button disabled={busy} onClick={() => void validate(d.id)} style={inputStyle}>Valider</button> : d.status === "VALIDATED" ? <button disabled={busy} onClick={() => void downloadReceipt(d)} style={inputStyle}>{t("Télécharger PDF")}</button> : "—"}</td></tr>)}
      {rows.length === 0 && <tr><td colSpan={9} style={{ padding: 18, color: "var(--muted)" }}>{t("Aucun don correspondant aux filtres.")}</td></tr>}
    </tbody></table></div><nav aria-label="Pagination des dons" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}><button disabled={page <= 1 || busy} onClick={() => setPage(p => p - 1)} style={inputStyle}>{t("Précédent")}</button><span>Page {page} sur {totalPages}</span><button disabled={page >= totalPages || busy} onClick={() => setPage(p => p + 1)} style={inputStyle}>{t("Suivant")}</button></nav></section>
  </main>;
}
