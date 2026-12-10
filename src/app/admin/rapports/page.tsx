"use client";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Summary = { currency: "HTG" | "USD"; validatedDonationsMinor: string; validatedDonationCount: number; expensesMinor: string; expenseCount: number; balanceMinor: string };
type Report = { period: { from: string | null; to: string | null }; summary: Summary[]; pendingDonationCount: number; byChannel: { currency: string; channel: string; amountMinor: string; count: number }[]; byCampaign: { currency: string; campaign: string; amountMinor: string; count: number }[] };
const field = { padding: "9px 12px", border: "1px solid #cbd5ce", borderRadius: 8, background: "white" };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function FinancialReportsPage() {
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
      if (!response.ok) throw new Error(result.error === "UNAUTHENTICATED" ? "Connexion requise." : result.error === "FORBIDDEN" ? "Accès non autorisé." : "Rapport indisponible.");
      setReport(result);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Erreur réseau."); }
    finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);
  function exportCsv() {
    const query = new URLSearchParams({ format: "csv" }); if (from) query.set("from", from); if (to) query.set("to", to);
    window.location.assign("/api/internal/reports/financial?" + query.toString());
  }
  return <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>← Espace administration</a>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><h1 style={{ fontSize: 34 }}>Synthèse financière</h1><p style={{ color: "var(--muted)" }}>Les totaux de dons incluent uniquement les dons validés. HTG et USD restent séparés.</p></div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={field}>Déconnexion</button>
    </header>
    <section style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", padding: 16, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <label style={{ display: "grid", gap: 5 }}>Du<input type="date" value={from} onChange={e => setFrom(e.target.value)} style={field} /></label>
      <label style={{ display: "grid", gap: 5 }}>Au<input type="date" value={to} onChange={e => setTo(e.target.value)} style={field} /></label>
      <button onClick={() => void load()} disabled={loading} style={{ ...field, background: "var(--brand)", color: "white" }}>{loading ? "Chargement…" : "Appliquer"}</button>
      <button onClick={exportCsv} style={field}>Exporter la synthèse CSV</button>
    </section>
    {error && <p role="alert" style={{ color: "#9f251d" }}>{error}</p>}
    {report && <>
      <p style={{ color: "var(--muted)" }}>Dons en attente : {report.pendingDonationCount} (exclus des recettes).</p>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 14, marginTop: 18 }}>
        {report.summary.map(item => <article key={item.currency} style={{ padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2>{item.currency}</h2><p style={{ color: "var(--muted)" }}>Dons validés ({item.validatedDonationCount})</p><strong style={{ fontSize: 25 }}>{money(item.validatedDonationsMinor, item.currency)}</strong>
          <p style={{ color: "var(--muted)" }}>Dépenses enregistrées ({item.expenseCount})</p><strong>{money(item.expensesMinor, item.currency)}</strong>
          <p style={{ borderTop: "1px solid #e2eae4", paddingTop: 12 }}>Solde calculé</p><strong style={{ fontSize: 22 }}>{money(item.balanceMinor, item.currency)}</strong>
        </article>)}
      </section>
      <section style={{ marginTop: 26, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>Répartition par campagne</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{["Campagne", "Devise", "Dons validés", "Nombre"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byCampaign.map((item, index) => <tr key={item.currency + item.campaign + index}><td style={{ padding: 10 }}>{item.campaign}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.amountMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.count}</td></tr>)}
          {report.byCampaign.length === 0 && <tr><td colSpan={4} style={{ padding: 14 }}>Aucun don validé pour cette période.</td></tr>}
        </tbody></table></div>
      </section>
      <section style={{ marginTop: 18, padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2>Répartition par canal</h2>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{["Canal", "Devise", "Montant", "Nombre"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {report.byChannel.map((item, index) => <tr key={item.currency + item.channel + index}><td style={{ padding: 10 }}>{item.channel}</td><td style={{ padding: 10 }}>{item.currency}</td><td style={{ padding: 10 }}>{money(item.amountMinor, item.currency)}</td><td style={{ padding: 10 }}>{item.count}</td></tr>)}
          {report.byChannel.length === 0 && <tr><td colSpan={4} style={{ padding: 14 }}>Aucun don validé pour cette période.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </main>;
}
