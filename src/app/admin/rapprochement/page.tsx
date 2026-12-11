"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState } from "react";

type ReconciliationRow = {
  attemptId: string;
  reference: string;
  transactionId: string | null;
  createdAt: string;
  amountMinor: string;
  currency: "HTG" | "USD";
  localStatus: string;
  donationStatus: string | null;
  providerStatus: string | null;
  result: "MATCHED" | "PENDING" | "REVIEW" | "UNAVAILABLE";
  detail: string;
};

type ReconciliationResponse = {
  checkedAt: string;
  windowDays: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  summary: { matched: number; pending: number; review: number; unavailable: number };
  rows: ReconciliationRow[];
  readOnly: true;
};

const fieldStyle = { padding: "9px 12px", border: "1px solid #cbd5ce", borderRadius: 8, background: "white" };
const resultLabel: Record<ReconciliationRow["result"], string> = {
  MATCHED: "Concordant",
  PENDING: "En attente",
  REVIEW: "À examiner",
  UNAVAILABLE: "Indisponible",
};
const resultStyle: Record<ReconciliationRow["result"], { background: string; color: string }> = {
  MATCHED: { background: "#e7f5eb", color: "#176534" },
  PENDING: { background: "#fff6df", color: "#875b08" },
  REVIEW: { background: "#fdebea", color: "#9f251d" },
  UNAVAILABLE: { background: "#edf0f2", color: "#48545d" },
};
const money = (minor: string, currency: "HTG" | "USD", lang: ReturnType<typeof resolveUiLanguage>) =>
  new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function TranzakReconciliationPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [days, setDays] = useState("30");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReconciliationResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/internal/treasury/reconciliation?days=" + days + "&page=" + page, { cache: "no-store" });
      const result = await response.json() as ReconciliationResponse & { error?: string };
      if (!response.ok) {
        if (response.status === 401) throw new Error("Connexion requise.");
        if (response.status === 403) throw new Error("Accès réservé à l’administration et à la trésorerie.");
        throw new Error("Le rapprochement est temporairement indisponible.");
      }
      setData(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Erreur réseau.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [days, page]);

  useEffect(() => { void load(); }, [load]);

  return (
    <main style={{ maxWidth: 1240, margin: "0 auto", padding: "32px 24px 72px" }}>
      <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 12 }}>
        <div>
          <h1 style={{ fontSize: 34, marginBottom: 8 }}>{t("Rapprochement Tranzak")}</h1>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>{t("Comparaison des transactions du prestataire avec les paiements et dons SOATY.")}</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} style={{ ...fieldStyle, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>
          {loading ? "Vérification…" : t("Actualiser les vérifications")}
        </button>
      </header>

      <section style={{ padding: 16, border: "1px solid #cbd5ce", borderRadius: 12, background: "#f7faf8", marginTop: 16 }}>
        <strong>{t("Mode lecture seule")}</strong>
        <p style={{ margin: "6px 0 0", color: "var(--muted)" }}>
          Cette page consulte Tranzak et compare les données. Elle ne modifie aucun paiement, ne valide aucun don, ne crée aucun reçu et ne déclenche aucun remboursement.
        </p>
      </section>

      <section style={{ display: "flex", alignItems: "end", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
        <label style={{ display: "grid", gap: 5 }}>Période
          <select value={days} onChange={event => { setDays(event.target.value); setPage(1); }} style={fieldStyle}>
            <option value="7">{t("7 derniers jours")}</option>
            <option value="30">{t("30 derniers jours")}</option>
            <option value="90">{t("90 derniers jours")}</option>
          </select>
        </label>
        {data && <span style={{ color: "var(--muted)", fontSize: 13 }}>Vérifié le {new Date(data.checkedAt).toLocaleString("fr-HT")}</span>}
      </section>

      {error && <p role="alert" style={{ color: "#9f251d", marginTop: 18 }}>{error}</p>}
      {loading && !data && <p style={{ color: "var(--muted)", marginTop: 18 }}>{t("Interrogation de Tranzak en cours…")}</p>}

      {data && <>
        <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 18 }}>Les indicateurs ci-dessous concernent uniquement la page affichée. Le total de la période et la pagination couvrent toutes les transactions.</p>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginTop: 12 }}>
          {([
            [t("Transactions examinées"), data.total],
            [t("Concordantes"), data.summary.matched],
            ["En attente", data.summary.pending],
            [t("À examiner"), data.summary.review],
            [t("Non vérifiables"), data.summary.unavailable],
          ] as [string, number][]).map(([label, value]) => (
            <article key={label} style={{ padding: 16, border: "1px solid #e2eae4", borderRadius: 12, background: "white" }}>
              <p style={{ color: "var(--muted)", margin: 0 }}>{label}</p>
              <strong style={{ display: "block", fontSize: 28, marginTop: 8 }}>{value}</strong>
            </article>
          ))}
        </section>



        <section style={{ overflowX: "auto", marginTop: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <table style={{ width: "100%", minWidth: 1080, borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr>{[t("Référence SOATY"), t("Date"), t("Montant"), t("Statut local"), t("Statut Tranzak"), t("Résultat"), t("Observation")].map(label =>
              <th key={label} style={{ padding: 12, borderBottom: "1px solid #e2eae4", fontSize: 13 }}>{label}</th>
            )}</tr></thead>
            <tbody>
              {data.rows.map(row => <tr key={row.attemptId}>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee", fontFamily: "monospace", fontSize: 12 }}>{row.reference}</td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee", whiteSpace: "nowrap" }}>{new Date(row.createdAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee", whiteSpace: "nowrap" }}>{money(row.amountMinor, row.currency, lang)}</td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee" }}>{row.localStatus}{row.donationStatus ? " / don " + row.donationStatus : " / sans don"}</td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee" }}>{row.providerStatus ?? "—"}</td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee" }}>
                  <span style={{ ...resultStyle[row.result], display: "inline-block", padding: "4px 8px", borderRadius: 999, fontSize: 12, fontWeight: 700 }}>{resultLabel[row.result]}</span>
                </td>
                <td style={{ padding: 12, borderBottom: "1px solid #edf1ee", minWidth: 300 }}>{row.detail}</td>
              </tr>)}
              {data.rows.length === 0 && <tr><td colSpan={7} style={{ padding: 20, color: "var(--muted)" }}>{t("Aucune transaction Tranzak sur cette période.")}</td></tr>}
            </tbody>
          </table>
        </section>

        <nav aria-label="Pagination des transactions" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
          <span style={{ color: "var(--muted)", fontSize: 13 }}>
            {data.total === 0 ? "Aucune transaction" : "Transactions " + ((data.page - 1) * data.pageSize + 1) + " à " + ((data.page - 1) * data.pageSize + data.rows.length) + " sur " + data.total}
            {" · Page " + data.page + " / " + Math.max(1, data.totalPages)}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => setPage(current => Math.max(1, current - 1))} disabled={loading || !data.hasPreviousPage} style={fieldStyle}>{t("Précédent")}</button>
            <button type="button" onClick={() => setPage(current => current + 1)} disabled={loading || !data.hasNextPage} style={fieldStyle}>{t("Suivant")}</button>
          </div>
        </nav>
      </>}
    </main>
  );
}
