"use client";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";

type Donor = {
  id: string; name: string; email: string | null; phone: string | null; createdAt: string;
  _count: { donations: number };
  givingSummary: { totalHTG: string; totalUSD: string; validatedDonationCount: number; lastDonationAt: string | null };
};
type Result = { donors: Donor[]; page: number; total: number; totalPages: number; permissions: { canCreate: boolean; canManage: boolean } };
const field = { width: "100%", padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", boxSizing: "border-box" as const };
const money = (minor: string, currency: "HTG" | "USD", lang: ReturnType<typeof resolveUiLanguage>) =>
  new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(minor) / 100);

function relationshipLabel(donor: Donor) {
  const summary = donor.givingSummary;
  if (summary.validatedDonationCount === 0) return "Nouveau";
  if (!summary.lastDonationAt) return "À vérifier";
  const daysSinceLastGift = (Date.now() - new Date(summary.lastDonationAt).getTime()) / 86_400_000;
  return daysSinceLastGift > 365 ? "À relancer" : "Actif";
}

export default function DonorsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [donors, setDonors] = useState<Donor[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [canCreate, setCanCreate] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (targetPage: number, term: string) => {
    const response = await fetch("/api/internal/donors?page=" + targetPage + "&q=" + encodeURIComponent(term), { cache: "no-store" });
    const data = await response.json() as Result & { error?: string };
    if (!response.ok) throw new Error(data.error === "FORBIDDEN" ? "Accès non autorisé." : "Impossible de charger les donateurs.");
    setDonors(data.donors); setPage(data.page); setTotal(data.total); setTotalPages(data.totalPages);
    setCanCreate(data.permissions.canCreate); setCanManage(data.permissions.canManage);
  }, []);

  useEffect(() => {
    let active = true; setLoading(true); setError("");
    void load(page, search).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Erreur de chargement."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, page, search]);

  function startEdit(donor: Donor) {
    if (!canManage) return;
    setEditing(donor.id); setName(donor.name); setEmail(donor.email ?? ""); setPhone(donor.phone ?? ""); setMessage(""); setError("");
  }
  function resetForm() { setEditing(null); setName(""); setEmail(""); setPhone(""); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing ? !canManage : !canCreate) { setError("Vous ne disposez pas des droits nécessaires."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/donors", {
        method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(editing ? { id: editing } : {}), name, email, phone }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error === "VALIDATION_ERROR" ? "Vérifiez le nom et l’adresse courriel." : "Enregistrement impossible. Vérifiez vos droits et réessayez.");
      resetForm(); setMessage(editing ? "Fiche mise à jour." : "Donateur ajouté."); setPage(1); await load(1, search);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>← Espace administration</a><h1 style={{ fontSize: 34, margin: "12px 0 4px" }}>{t("Gestion des donateurs")}</h1><p style={{ color: "var(--muted)", marginTop: 0 }}>{t("Profils, historique et activité réelle des contributions validées.")}</p></div>
      <button type="button" onClick={() => void signOut({ callbackUrl: "/connexion" })} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", color: "var(--brand)" }}>{t("Déconnexion")}</button>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    {(canCreate || canManage) && <section style={{ marginTop: 24, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{editing ? "Modifier une fiche" : "Ajouter un donateur"}</h2>
      <form onSubmit={save} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Nom complet")}<input required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Courriel (facultatif)")}<input type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Téléphone (facultatif)")}<input maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} style={field} /></label>
        <div style={{ display: "flex", gap: 8 }}><button disabled={busy} type="submit" style={{ padding: 12, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700 }}>{busy ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter"}</button>{editing && <button type="button" onClick={resetForm} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, background: "white" }}>{t("Annuler")}</button>}</div>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 12, marginBottom: 0 }}>{t("Ne collectez que les coordonnées nécessaires. Les fiches ne peuvent pas être supprimées depuis cette interface afin de préserver les liens avec les dons et les justificatifs.")}</p>
    </section>}
    <section style={{ marginTop: 28 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><h2>Donateurs ({total})</h2><form onSubmit={e => { e.preventDefault(); setPage(1); setSearch(query.trim()); }} style={{ display: "flex", gap: 8 }}><input aria-label={t("Rechercher un donateur")} placeholder={t("Nom, courriel ou téléphone")} value={query} onChange={e => setQuery(e.target.value)} style={{ ...field, width: 260 }} /><button type="submit" style={{ padding: "9px 14px", border: "1px solid #cbd5ce", borderRadius: 8, background: "white" }}>{t("Rechercher")}</button></form></div>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1040, textAlign: "left" }}><thead><tr>{["Donateur", "Dons validés", "Total HTG", "Total USD", "Relation", "Historique"].map(x => <th key={x} style={{ padding: 14, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}{canManage && <th style={{ padding: 14, borderBottom: "1px solid #e2eae4" }}>{t("Action")}</th>}</tr></thead><tbody>
        {donors.map(d => <tr key={d.id}>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><strong>{d.name}</strong><br /><span style={{ color: "var(--muted)", fontSize: 13 }}>{d.email ?? "Aucun courriel"}{d.phone ? " · " + d.phone : ""}</span></td>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>{d.givingSummary.validatedDonationCount}</td>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee", whiteSpace: "nowrap" }}>{money(d.givingSummary.totalHTG, "HTG", lang)}</td>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee", whiteSpace: "nowrap" }}>{money(d.givingSummary.totalUSD, "USD", lang)}</td>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><strong>{relationshipLabel(d)}</strong>{d.givingSummary.lastDonationAt && <><br /><span style={{ color: "var(--muted)", fontSize: 12 }}>Dernier don : {new Date(d.givingSummary.lastDonationAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</span></>}</td>
          <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><a href={"/admin/donateurs/" + encodeURIComponent(d.id)} style={{ color: "var(--brand)", fontWeight: 700 }}>Voir l’historique</a></td>
          {canManage && <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><button type="button" onClick={() => startEdit(d)} style={{ padding: "8px 10px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white" }}>{t("Modifier")}</button></td>}
        </tr>)}
        {loading && <tr><td colSpan={canManage ? 7 : 6} style={{ padding: 18 }}>{t("Chargement…")}</td></tr>}{!loading && donors.length === 0 && <tr><td colSpan={canManage ? 7 : 6} style={{ padding: 18, color: "var(--muted)" }}>Aucun donateur trouvé.</td></tr>}
      </tbody></table></div>
      <nav aria-label="Pagination des donateurs" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}><button type="button" disabled={loading || page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white" }}>{t("Précédent")}</button><span aria-live="polite" style={{ color: "var(--muted)", fontSize: 14 }}>Page {page} sur {totalPages} · {total} donateur(s)</span><button type="button" disabled={loading || page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white" }}>{t("Suivant")}</button></nav>
    </section>
  </main>;
}
