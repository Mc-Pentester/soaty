"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";

type RefundCase = {
  id: string; paymentAttemptId: string; duplicateOfAttemptId: string; providerTransactionId: string;
  amountMinor: string; currency: "HTG" | "USD"; status: "PENDING_REVIEW" | "APPROVED" | "SUBMITTED" | "REFUNDED" | "REJECTED" | "FAILED";
  providerRefundReference: string | null; proofReference: string | null; decisionReason: string | null; resolutionNotes: string | null;
  createdAt: string; paymentAttempt: { reference: string; paymentMethod: "MONCASH" | "NATCASH"; donationIntent: { name: string; email: string | null } };
};

const statusLabel: Record<RefundCase["status"], string> = {
  PENDING_REVIEW: "À examiner", APPROVED: "Approuvé", SUBMITTED: "Soumis à Tranzak",
  REFUNDED: "Remboursé (preuve enregistrée)", REJECTED: "Rejeté", FAILED: "Échec du remboursement",
};
const transitions: Record<RefundCase["status"], RefundCase["status"][]> = {
  PENDING_REVIEW: ["APPROVED", "REJECTED"], APPROVED: ["SUBMITTED"],
  SUBMITTED: ["REFUNDED", "FAILED"], REFUNDED: [], REJECTED: [], FAILED: ["APPROVED"],
};
const field = { width: "100%", boxSizing: "border-box" as const, padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function RefundCasesPage() {
  const search = useSearchParams();
  const lang = resolveUiLanguage(search.get("lang"));
  const copy = lang === "ht" ? {
    title: "Swivi ranbousman", intro: "Dosye peman doub. SOATY pa lanse ranbousman otomatik.",
    empty: "Pa gen dosye ranbousman pou kounye a.", notes: "Nòt obligatwa sou aksyon an",
    decision: "Rezon desizyon", provider: "Referans ranbousman Tranzak", proof: "Referans prèv ranbousman",
    save: "Anrejistre etap la", loading: "Chajman...", error: "Pa kapab chaje dosye yo.",
    warning: "Make « ranbouse » sèlman apre ou fin verifye ranbousman an nan Tranzak epi anrejistre referans ak prèv li.",
    back: "← Trezò", nextStep: "Pwochen etap", donorWithoutEmail: "Donatè san imèl", reference: "Referans SOATY", duplicateTransaction: "Tranzak tranzaksyon an doub", originalPayment: "Premye peman", lastNote: "Dènye nòt",
  } : lang === "en" ? {
    title: "Refund tracking", intro: "Duplicate-payment cases. SOATY never initiates automatic refunds.",
    empty: "There are no refund cases.", notes: "Required action notes", decision: "Decision reason",
    provider: "Tranzak refund reference", proof: "Refund proof reference", save: "Save step",
    loading: "Loading...", error: "Could not load refund cases.",
    warning: "Mark as refunded only after verifying the refund in Tranzak and recording its reference and proof.",
    back: "← Treasury", nextStep: "Next step", donorWithoutEmail: "Donor without email", reference: "SOATY reference", duplicateTransaction: "Duplicate Tranzak transaction", originalPayment: "Original payment", lastNote: "Latest note",
  } : {
    title: "Suivi des remboursements", intro: "Dossiers de paiements en double. SOATY ne déclenche aucun remboursement automatique.",
    empty: "Aucun dossier de remboursement pour le moment.", notes: "Note obligatoire sur l’action",
    decision: "Motif de la décision", provider: "Référence de remboursement Tranzak",
    proof: "Référence de la preuve de remboursement", save: "Enregistrer l’étape",
    loading: "Chargement…", error: "Impossible de charger les dossiers.",
    warning: "Ne marquez « remboursé » qu’après vérification du remboursement dans Tranzak et enregistrement de sa référence et de sa preuve.",
    back: "← Trésorerie", nextStep: "Étape suivante", donorWithoutEmail: "Donateur sans courriel", reference: "Référence SOATY", duplicateTransaction: "Transaction Tranzak en doublon", originalPayment: "Paiement initial", lastNote: "Dernière note",
  };
  const statuses: Record<RefundCase["status"], string> = lang === "ht" ? {
    PENDING_REVIEW: "Pou egzamine", APPROVED: "Apwouve", SUBMITTED: "Voye bay Tranzak",
    REFUNDED: "Ranbouse (prèv anrejistre)", REJECTED: "Rejte", FAILED: "Ranbousman echwe",
  } : lang === "en" ? {
    PENDING_REVIEW: "Needs review", APPROVED: "Approved", SUBMITTED: "Submitted to Tranzak",
    REFUNDED: "Refunded (proof recorded)", REJECTED: "Rejected", FAILED: "Refund failed",
  } : statusLabel;
  const [rows, setRows] = useState<RefundCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/internal/refund-cases", { cache: "no-store" });
      const data = await response.json() as { cases?: RefundCase[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? copy.error);
      setRows(data.cases ?? []);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : copy.error); }
    finally { setLoading(false); }
  }, [copy.error]);
  useEffect(() => { void load(); }, [load]);

  async function updateCase(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/refund-cases?id=" + encodeURIComponent(id), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: form.get("status"), notes: form.get("notes"),
          decisionReason: form.get("decisionReason") || undefined,
          providerRefundReference: form.get("providerRefundReference") || undefined,
          proofReference: form.get("proofReference") || undefined,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "UPDATE_FAILED");
      setMessage(lang === "ht" ? "Etap la anrejistre." : lang === "en" ? "Step recorded." : "Étape enregistrée.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "UPDATE_FAILED"); }
    finally { setBusy(null); }
  }

  return <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/tresorerie" style={{ color: "var(--muted)", textDecoration: "none" }}>{copy.back}</a>
    <header style={{ margin: "14px 0 20px" }}>
      <h1 style={{ fontSize: 34, margin: "8px 0" }}>{copy.title}</h1>
      <p style={{ color: "var(--muted)" }}>{copy.intro}</p>
      <p role="note" style={{ padding: 12, borderRadius: 8, background: "#fff8e8", color: "#6b4b12" }}>{copy.warning}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    {loading ? <p>{copy.loading}</p> : rows.length === 0 ? <p>{copy.empty}</p> :
      <div style={{ display: "grid", gap: 16 }}>
        {rows.map(row => <article key={row.id} style={{ padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
            <div><strong>{row.paymentAttempt.donationIntent.name}</strong><div style={{ color: "var(--muted)", fontSize: 13 }}>{row.paymentAttempt.donationIntent.email ?? copy.donorWithoutEmail}</div></div>
            <strong style={{ fontSize: 22 }}>{money(row.amountMinor, row.currency)}</strong>
          </div>
          <p style={{ marginBottom: 6 }}><strong>{statuses[row.status]}</strong> · {row.paymentAttempt.paymentMethod} · {new Date(row.createdAt).toLocaleString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</p>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 8, fontSize: 13 }}>
            <div><dt style={{ color: "var(--muted)" }}>{copy.reference}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{row.paymentAttempt.reference}</dd></div>
            <div><dt style={{ color: "var(--muted)" }}>{copy.duplicateTransaction}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{row.providerTransactionId}</dd></div>
            <div><dt style={{ color: "var(--muted)" }}>{copy.originalPayment}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{row.duplicateOfAttemptId}</dd></div>
            {row.providerRefundReference && <div><dt style={{ color: "var(--muted)" }}>{copy.provider}</dt><dd style={{ margin: 0 }}>{row.providerRefundReference}</dd></div>}
            {row.proofReference && <div><dt style={{ color: "var(--muted)" }}>{copy.proof}</dt><dd style={{ margin: 0 }}>{row.proofReference}</dd></div>}
          </dl>
          {transitions[row.status].length > 0 && <form onSubmit={event => void updateCase(event, row.id)} style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 5 }}>{copy.nextStep}<select name="status" required style={field}>{transitions[row.status].map(status => <option key={status} value={status}>{statusLabel[status]}</option>)}</select></label>
            {["APPROVED", "REJECTED"].some(status => transitions[row.status].includes(status as RefundCase["status"])) &&
              <label style={{ display: "grid", gap: 5 }}>{copy.decision}<input name="decisionReason" required maxLength={500} defaultValue={row.decisionReason ?? ""} style={field} /></label>}
            {transitions[row.status].some(status => ["SUBMITTED", "REFUNDED"].includes(status)) &&
              <label style={{ display: "grid", gap: 5 }}>{copy.provider}<input name="providerRefundReference" required maxLength={120} defaultValue={row.providerRefundReference ?? ""} style={field} /></label>}
            {transitions[row.status].includes("REFUNDED") &&
              <label style={{ display: "grid", gap: 5 }}>{copy.proof}<input name="proofReference" required maxLength={500} defaultValue={row.proofReference ?? ""} style={field} /></label>}
            <label style={{ display: "grid", gap: 5, gridColumn: "1 / -1" }}>{copy.notes}<textarea name="notes" required minLength={3} maxLength={1000} style={{ ...field, minHeight: 70 }} /></label>
            <div><button disabled={busy === row.id} type="submit" style={{ ...field, width: "auto", background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy === row.id ? copy.loading : copy.save}</button></div>
          </form>}
          {row.resolutionNotes && <p style={{ color: "var(--muted)", fontSize: 13 }}>{copy.lastNote} : {row.resolutionNotes}</p>}
        </article>)}
      </div>}
  </main>;
}
