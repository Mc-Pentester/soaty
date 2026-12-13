"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { resolveUiLanguage } from "@/lib/ui-language";

type Currency = "HTG" | "USD";
type Report = {
  campaign: { id: string; title: string; targetMinor: string; targetCurrency: Currency; status: string };
  totals: { currency: Currency; amountMinor: string; count: number }[];
  contributions: { id: string; amountMinor: string; currency: Currency; validatedAt: string | null; createdAt: string; receiptNumber: string | null }[];
};
const copy = {
  fr: { back: "← Retour aux campagnes", title: "Rapport financier", loading: "Chargement du rapport…", error: "Impossible de charger le rapport financier.", total: "Total des dons validés", count: "contributions", history: "Historique des contributions validées", date: "Date de validation", amount: "Montant", receipt: "Reçu", empty: "Aucune contribution validée pour cette campagne.", latest: "Les 100 contributions validées les plus récentes sont affichées.", goal: "Objectif" },
  ht: { back: "← Retounen nan kanpay yo", title: "Rapò finansye", loading: "Rapò a ap chaje…", error: "Nou pa kapab chaje rapò finansye a.", total: "Total don valide yo", count: "kontribisyon", history: "Istwa kontribisyon valide yo", date: "Dat validasyon", amount: "Montan", receipt: "Resi", empty: "Pa gen kontribisyon valide pou kanpay sa a.", latest: "Nou montre 100 dènye kontribisyon valide yo.", goal: "Objektif" },
  en: { back: "← Back to campaigns", title: "Financial report", loading: "Loading report…", error: "Unable to load the financial report.", total: "Validated donations total", count: "contributions", history: "Validated contribution history", date: "Validation date", amount: "Amount", receipt: "Receipt", empty: "No validated contributions for this campaign.", latest: "The 100 most recent validated contributions are shown.", goal: "Goal" },
} as const;

export default function CampaignReportPage() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const lang = resolveUiLanguage(search.get("lang"));
  const t = copy[lang];
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/internal/campaigns/" + encodeURIComponent(params.id) + "/report", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("REPORT_UNAVAILABLE");
        return await response.json() as Report;
      })
      .then(data => { if (active) setReport(data); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.id]);

  const locale = lang === "en" ? "en-US" : lang === "ht" ? "ht-HT" : "fr-HT";
  const money = (minor: string, currency: Currency) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(minor) / 100);
  const date = (value: string | null) => value ? new Date(value).toLocaleString(locale) : "—";

  return <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 72px" }}>
    <Link href={"/admin/campagnes?lang=" + lang} style={{ color: "var(--muted)", textDecoration: "none" }}>{t.back}</Link>
    {loading ? <p role="status">{t.loading}</p> : error || !report ? <p role="alert">{t.error}</p> : <>
      <header style={{ margin: "18px 0 24px" }}>
        <h1 style={{ fontSize: 32, margin: "0 0 8px" }}>{t.title} — {report.campaign.title}</h1>
        <p style={{ color: "var(--muted)" }}>{t.goal}: {money(report.campaign.targetMinor, report.campaign.targetCurrency)}</p>
      </header>
      <section aria-label={t.total} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
        {report.totals.map(total => <article key={total.currency} style={{ padding: 18, border: "1px solid #e2eae4", borderRadius: 12, background: "white" }}>
          <p style={{ margin: 0, color: "var(--muted)" }}>{t.total} · {total.currency}</p>
          <strong style={{ display: "block", fontSize: 25, marginTop: 8 }}>{money(total.amountMinor, total.currency)}</strong>
          <span>{total.count} {t.count}</span>
        </article>)}
      </section>
      <section style={{ marginTop: 30 }}>
        <h2>{t.history}</h2>
        {report.contributions.length === 0 ? <p>{t.empty}</p> : <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", background: "white" }}>
            <thead><tr>{[t.date,t.amount,t.receipt].map(label => <th key={label} style={{ textAlign: "left", padding: 12, borderBottom: "1px solid #dbe4dd" }}>{label}</th>)}</tr></thead>
            <tbody>{report.contributions.map(row => <tr key={row.id}>
              <td style={{ padding: 12, borderBottom: "1px solid #edf1ee" }}>{date(row.validatedAt ?? row.createdAt)}</td>
              <td style={{ padding: 12, borderBottom: "1px solid #edf1ee", whiteSpace: "nowrap" }}>{money(row.amountMinor, row.currency)}</td>
              <td style={{ padding: 12, borderBottom: "1px solid #edf1ee" }}>{row.receiptNumber ?? "—"}</td>
            </tr>)}</tbody>
          </table>
          <p style={{ color: "var(--muted)", fontSize: 13 }}>{t.latest}</p>
        </div>}
      </section>
    </>}
  </main>;
}
