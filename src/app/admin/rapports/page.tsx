"use client";

import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { ORGANIZATION_DOCUMENT_IDENTITY } from "@/lib/organization-identity";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Summary = { currency: "HTG" | "USD"; validatedDonationsMinor: string; validatedDonationCount: number; expensesMinor: string; expenseCount: number; balanceMinor: string };
type Breakdown = { currency: string; amountMinor: string; count: number };
type Report = {
  period: { from: string | null; to: string | null; timeZone: string };
  summary: Summary[];
  pendingDonationCount: number;
  byChannel: (Breakdown & { channel: string })[];
  byCampaign: (Breakdown & { campaign: string })[];
  byExpenseCategory: (Breakdown & { category: string })[];
  byBudget: { id: string; name: string; scope: string; scopeType: string; currency: string; allocatedMinor: string; expensesInPeriodMinor: string; expenseCountInPeriod: number; startsAt: string; endsAt: string }[];
};
const field = { padding: "9px 12px", border: "1px solid #cbd5ce", borderRadius: 8, background: "white" };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function FinancialReportsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [report, setReport] = useState<Report | null>(null);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const query = new URLSearchParams(); if (from) query.set("from", from); if (to) query.set("to", to);
      const response = await fetch("/api/internal/reports/financial?" + query.toString(), { cache: "no-store" });
      const result = await response.json() as Report & { error?: string };
      if (!response.ok) throw new Error(result.error === "UNAUTHENTICATED" ? "Connexion requise." : result.error === "FORBIDDEN" ? "Accès non autorisé." : result.error === "INVALID_DATE_RANGE" ? "La date de début doit précéder la date de fin." : t("Rapport indisponible."));
      setReport(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Erreur réseau."); }
    finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);
  function exportCsv() {
    const query = new URLSearchParams({ format: "csv" }); if (from) query.set("from", from); if (to) query.set("to", to);
    window.location.assign("/api/internal/reports/financial?" + query.toString());
  }
  return <main className="financial-report-document" style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 72px" }}>
    <style jsx global>{`@media print{@page{size:A4;margin:14mm}body *{visibility:hidden!important}.financial-report-document,.financial-report-document *{visibility:visible!important}.financial-report-document{position:absolute!important;left:0!important;top:0!important;width:100%!important;max-width:none!important;padding:0!important;background:#fff!important;color:#111!important}.financial-print-header{display:flex!important;align-items:center;gap:16px;border-bottom:2px solid #159b62;padding-bottom:12px;margin-bottom:18px}.financial-print-header img{width:72px;height:72px;object-fit:contain}.financial-print-header h1{font-size:20px;margin:0}.financial-print-header p{margin:4px 0}.financial-report-controls,.financial-report-document>a,.financial-report-document button{display:none!important}section{break-inside:avoid}table{font-size:9px!important}}`}</style>
    <header className="financial-print-header" style={{display:"none"}}><img src={ORGANIZATION_DOCUMENT_IDENTITY.logoPath} alt="Logo SOATY"/><div><h1>{ORGANIZATION_DOCUMENT_IDENTITY.name} — {ORGANIZATION_DOCUMENT_IDENTITY.fullName}</h1><p>{[ORGANIZATION_DOCUMENT_IDENTITY.address,ORGANIZATION_DOCUMENT_IDENTITY.phone,ORGANIZATION_DOCUMENT_IDENTITY.email,ORGANIZATION_DOCUMENT_IDENTITY.website].filter(Boolean).join(" · ")}</p><p>Rapport financier et transparence · {new Date().toLocaleDateString("fr-HT")}</p></div></header>
    <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><h1 style={{ fontSize: 34 }}>{t("Rapports financiers et transparence")}</h1><p style={{ color: "var(--muted)" }}>{t("Vue consolidée des dons validés, dépenses, budgets et affectations. HTG et USD sont toujours présentés séparément.")}</p></div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={field}>{t("Déconnexion")}</button>
    </header>
    <section className="financial-report-controls" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", padding: 16, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <label style={{ display: "grid", gap: 5 }}>{t("Du (heure d’Haïti)")}<input type="date" value={from} onChange={e => setFrom(e.target.value)} style={field} /></label>
      <label style={{ display: "grid", gap: 5 }}>{t("Au (heure d’Haïti)")}<input type="date" value={to} onChange={e => setTo(e.target.value)} style={field} /></label>
      <button onClick={() => void load()} disabled={loading} style={{ ...field, background: "var(--brand)", color: "white" }}>{loading ? "Chargement…" : t("Appliquer")}</button>
      <button onClick={exportCsv} style={field}>{t("Exporter l’état complet (CSV)")}</button>
      <button onClick={() => window.print()} style={field}>{t("Imprimer / Enregistrer en PDF")}</button>
    </section>
    {error && <p role="alert" style={{ color: "#9f251d" }}>{error}</p>}
    {report && <>
      <p style={{ color: "var(--muted)" }}>Dons en attente : {report.pendingDonationCount} (exclus des recettes). Les données sont filtrées selon le calendrier haïtien (America/Port-au-Prince).</p>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 14, marginTop: 18 }}>
        {report.summary.map(item => <article key={item.currency} style={{ padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2>{item.currency}</h2><p style={{ color: "var(--muted)" }}>Dons validés ({item.validatedDonationCount})</p><strong style={{ fontSize: 25 }}>{money(item.validatedDonationsMinor, item.currency)}</strong>
          <p style={{ color: "var(--muted)" }}>Dépenses enregistrées ({item.expenseCount})</p><strong>{money(item.expensesMinor, item.currency)}</strong>
          <p style={{ borderTop: "1px solid #e2eae4", paddingTop: 12 }}>{t("Solde net calculé")}</p><strong style={{ fontSize: 22 }}>{money(item.balanceMinor, item.currency)}</strong>
        </article>)}
      </section>
      <section style={{ marginTop: 26, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>{t("Dons par campagne")}</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Campagne"), t("Devise"), "Dons validés", "Nombre"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byCampaign.map((item, index) => <tr key={item.currency + item.campaign + index}><td style={{ padding: 10 }}>{item.campaign}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.amountMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.count}</td></tr>)}
          {report.byCampaign.length === 0 && <tr><td colSpan={4} style={{ padding: 14 }}>{t("Aucun don validé pour cette période.")}</td></tr>}
        </tbody></table></div>
      </section>
      <section style={{ marginTop: 18, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>{t("Dons par canal")}</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Canal"), t("Devise"), t("Montant"), "Nombre"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byChannel.map((item, index) => <tr key={item.currency + item.channel + index}><td style={{ padding: 10 }}>{item.channel}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.amountMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.count}</td></tr>)}
          {report.byChannel.length === 0 && <tr><td colSpan={4} style={{ padding: 14 }}>{t("Aucun don validé pour cette période.")}</td></tr>}
        </tbody></table></div>
      </section>
      <section style={{ marginTop: 18, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>{t("Dépenses par catégorie")}</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Catégorie"), t("Devise"), t("Montant"), "Nombre de dépenses"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byExpenseCategory.map((item, index) => <tr key={item.currency + item.category + index}><td style={{ padding: 10 }}>{item.category}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.amountMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.count}</td></tr>)}
          {report.byExpenseCategory.length === 0 && <tr><td colSpan={4} style={{ padding: 14 }}>{t("Aucune dépense pour cette période.")}</td></tr>}
        </tbody></table></div>
      </section>
      <section style={{ marginTop: 18, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>{t("Budgets et dépenses imputées")}</h2>
        <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("L’enveloppe affiche le montant total du budget. Les dépenses imputées sont calculées sur la période sélectionnée; elles ne représentent pas nécessairement le réalisé cumulé du budget.")}</p>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{["Budget", "Campagne / programme", t("Devise"), "Enveloppe totale", "Dépenses de la période", "Nombre", "Période du budget"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byBudget.map(item => <tr key={item.id}><td style={{ padding: 10 }}>{item.name}</td><td style={{ padding: 10 }}>{item.scope}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.allocatedMinor, item.currency)}</td><td style={{ padding: 10 }}>{money(item.expensesInPeriodMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.expenseCountInPeriod}</td><td style={{ padding: 10, whiteSpace: "nowrap" }}>{new Date(item.startsAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")} – {new Date(item.endsAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td></tr>)}
          {report.byBudget.length === 0 && <tr><td colSpan={7} style={{ padding: 14 }}>{t("Aucun budget sur cette période.")}</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </main>;
}
