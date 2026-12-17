"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { withUiLanguage } from "@/lib/admin-workspace-navigation";
import { useCallback, useEffect, useState } from "react";

type Approval = {
  id: string;
  createdAt: string;
  submittedBy: { id: string; name: string; email: string } | null;
  expense: {
    id: string; description: string; amountMinor: string; currency: "HTG" | "USD";
    category: string; incurredAt: string; createdAt: string; requestReason: string | null;
    campaign: { id: string; title: string } | null; program: { id: string; title: string } | null;
    documents: { id: string; originalName: string; mimeType: string; sizeBytes: number }[];
    budget: { name: string } | null;
  };
};
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" };
const localeFor = (lang: "fr" | "ht" | "en") => lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT";
const money = (minor: string, currency: string, locale: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(minor) / 100);

export default function ExpenseApprovalsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = useCallback((value: string) => adminFormText(lang, value), [lang]);

  const [rows, setRows] = useState<Approval[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/internal/expense-approvals", { cache: "no-store" });
    const data = await response.json() as { approvals?: Approval[]; error?: string };
    if (!response.ok) throw new Error(t(data.error === "FORBIDDEN" ? "Accès réservé aux administrateurs et trésoriers." : "Chargement impossible."));
    setRows(data.approvals ?? []);
  }, [t]);

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : t("Erreur réseau."))); }, [load, t]);

  async function decide(expenseId: string, decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES") {
    const reason = (reasons[expenseId] ?? "").trim();
    if (reason.length < 3) { setError(t("Le motif de décision est obligatoire (3 caractères minimum).")); return; }
    setBusyId(expenseId); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/expense-approvals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expenseId, decision, reason }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) {
        const messages: Record<string, string> = {
          SELF_APPROVAL_FORBIDDEN: "Une personne ne peut pas approuver sa propre dépense.",
          EXPENSE_DOCUMENT_REQUIRED: "Ajoutez d’abord un justificatif privé à cette dépense.",
          APPROVAL_ALREADY_DECIDED: "Cette demande a déjà été traitée.",
          BUDGET_LIMIT_EXCEEDED: "Approbation bloquée : cette dépense ferait dépasser le budget disponible. Vérifiez les demandes en attente et les dépenses déjà approuvées.",
          BUDGET_CURRENCY_MISMATCH: "La devise de la dépense ne correspond pas à celle du budget.",
          BUDGET_CONCURRENT_UPDATE: "Le budget vient d’être utilisé par une autre approbation. Actualisez la page et vérifiez le disponible avant de réessayer.",
        };
        throw new Error(t(messages[data.error ?? ""] ?? "Décision impossible."));
      }
      setMessage(decision === "APPROVE" ? t("Dépense approuvée et comptabilisée.") : decision === "REQUEST_CHANGES" ? t("Corrections demandées. Le demandeur pourra modifier sa demande et la soumettre à nouveau.") : t("Dépense rejetée; elle reste exclue des rapports financiers."));
      setReasons(current => ({ ...current, [expenseId]: "" }));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Erreur réseau.")); }
    finally { setBusyId(""); }
  }

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href={withUiLanguage("/admin", lang, searchParams.toString())} style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 34, margin: "8px 0" }}>{t("Approbation des dépenses")}</h1>
      <p style={{ color: "var(--muted)" }}>{t("Chaque demande est vérifiée par un autre membre habilité. Une dépense n’entre dans les budgets et rapports qu’après approbation.")}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ display: "grid", gap: 14, marginTop: 20 }}>
      {rows.map(row => <article key={row.id} style={{ padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div><h2 style={{ margin: "0 0 6px", fontSize: 20 }}>{row.expense.description}</h2><p style={{ margin: 0, color: "var(--muted)" }}>{row.expense.category} · {new Date(row.expense.incurredAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")} · {t("Demande du")} {new Date(row.createdAt).toLocaleDateString(localeFor(lang))}</p></div>
          <strong style={{ fontSize: 21, whiteSpace: "nowrap" }}>{money(row.expense.amountMinor, row.expense.currency, localeFor(lang))}</strong>
        </div>
        <p style={{ marginBottom: 8 }}>{t("Projet / programme :")} <strong>{row.expense.campaign?.title ?? row.expense.program?.title ?? t("Fonctionnement général / non affecté")}</strong></p>
        <p style={{ marginBottom: 8 }}>{t("Motif de la demande :")} {row.expense.requestReason ?? "—"}</p>
        <p style={{ marginBottom: 8 }}>{t("Soumise par :")} <strong>{row.submittedBy?.name ?? t("Compte historique")}</strong>{row.expense.budget ? " · " + t("Budget :") + " " + row.expense.budget.name : " · " + t("Sans imputation budgétaire")}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0" }}>
          {row.expense.documents.map(doc => <a key={doc.id} href={"/api/internal/expense-documents/" + encodeURIComponent(doc.id)} style={{ color: "var(--brand)", overflowWrap: "anywhere" }}>{doc.originalName} ({Math.ceil(doc.sizeBytes / 1024)} {t("Ko")})</a>)}
          {row.expense.documents.length === 0 && <span style={{ color: "#9f251d" }}>{t("Justificatif manquant — approbation bloquée.")}</span>}
        </div>
        <label style={{ display: "grid", gap: 6, marginTop: 14 }}>{t("Motif de décision")}<textarea value={reasons[row.expense.id] ?? ""} onChange={e => setReasons(current => ({ ...current, [row.expense.id]: e.target.value }))} required minLength={3} maxLength={500} placeholder={t("Vérification du justificatif et justification de la décision…")} style={{ ...field, minHeight: 72 }} /></label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <button type="button" disabled={busyId === row.expense.id || row.expense.documents.length === 0} onClick={() => void decide(row.expense.id, "APPROVE")} style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busyId === row.expense.id ? t("Traitement…") : t("Approuver")}</button>
          <button type="button" disabled={busyId === row.expense.id} onClick={() => void decide(row.expense.id, "REQUEST_CHANGES")} style={field}>{t("Demander des corrections")}</button>
          <button type="button" disabled={busyId === row.expense.id} onClick={() => void decide(row.expense.id, "REJECT")} style={{ ...field, color: "#9f251d" }}>{t("Rejeter définitivement")}</button>
        </div>
      </article>)}
      {rows.length === 0 && <p style={{ padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>{t("Aucune dépense en attente d’approbation.")}</p>}
    </section>
  </main>;
}
