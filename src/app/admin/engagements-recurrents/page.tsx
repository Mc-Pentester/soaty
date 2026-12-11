"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Commitment = {
  id: string; reference: string; name: string; email: string | null; phone: string | null;
  amountMinor: string; currency: "HTG" | "USD"; frequency: "MONTHLY" | "QUARTERLY" | "YEARLY";
  purpose: "GENERAL" | "PROGRAM_SPONSORSHIP"; status: "ACTIVE" | "PAUSED" | "CANCELLED";
  nextDueAt: string; createdAt: string; campaign: { id: string; title: string } | null;
};
const style = { padding: "9px 11px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", font: "inherit" };
const money = (minor: string, currency: string, lang: ReturnType<typeof resolveUiLanguage>) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const frequencyLabel = (frequency: Commitment["frequency"]) => frequency === "MONTHLY" ? "Mensuel" : frequency === "QUARTERLY" ? "Trimestriel" : "Annuel";

export default function RecurringCommitmentsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [rows, setRows] = useState<Commitment[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/internal/recurring-donations", { cache: "no-store" });
    const data = await response.json() as { commitments?: Commitment[]; error?: string };
    if (!response.ok) throw new Error(data.error === "FORBIDDEN" ? "Accès non autorisé." : "Chargement impossible.");
    setRows(data.commitments ?? []);
  }, []);
  useEffect(() => { void load().catch(reason => setError(reason instanceof Error ? reason.message : "Erreur réseau.")); }, [load]);

  async function update(id: string, status: "ACTIVE" | "PAUSED" | "CANCELLED") {
    if (status === "CANCELLED" && !window.confirm(t("Annuler définitivement cet engagement ?"))) return;
    setBusy(id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/recurring-donations", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error === "COMMITMENT_CANCELLED" ? t("Cet engagement est déjà annulé.") : "Modification impossible.");
      setMessage(status === "PAUSED" ? t("Engagement mis en pause.") : status === "ACTIVE" ? t("Engagement réactivé.") : t("Engagement annulé."));
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Erreur réseau."); }
    finally { setBusy(""); }
  }

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a><h1 style={{ fontSize: 32, margin: "12px 0 4px" }}>{t("Engagements récurrents et parrainages")}</h1><p style={{ color: "var(--muted)" }}>{t("Suivi des engagements déclarés. Une échéance n’est pas un paiement encaissé.")}</p></div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={style}>{t("Déconnexion")}</button>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ display: "grid", gap: 12, marginTop: 20 }}>
      {rows.map(row => <article key={row.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 16, padding: 18, background: "white", border: "1px solid #e2eae4", borderRadius: 10 }}>
        <div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}><strong>{row.name}</strong><strong>{money(row.amountMinor, row.currency, lang)} / {frequencyLabel(row.frequency).toLowerCase()}</strong><span style={{ fontSize: 12, color: "var(--muted)" }}>{row.reference}</span></div>
          <p style={{ margin: "8px 0", fontSize: 13 }}>{row.email ?? "—"} · {row.phone ?? "—"}</p>
          <p style={{ margin: "4px 0", fontSize: 13 }}>Type : {row.purpose === "PROGRAM_SPONSORSHIP" ? "Parrainage de programme" : "Soutien général"} · {row.campaign?.title ?? "SOATY"}</p>
          <p style={{ margin: "4px 0", fontSize: 12, color: "var(--muted)" }}>Première échéance à organiser : {new Date(row.nextDueAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")} · Statut : {row.status === "ACTIVE" ? "Actif" : row.status === "PAUSED" ? "En pause" : "Annulé"}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 130 }}>
          {row.status === "ACTIVE" && <button disabled={busy === row.id} onClick={() => void update(row.id, "PAUSED")} style={style}>{t("Mettre en pause")}</button>}
          {row.status === "PAUSED" && <button disabled={busy === row.id} onClick={() => void update(row.id, "ACTIVE")} style={style}>{t("Réactiver")}</button>}
          {row.status !== "CANCELLED" && <button disabled={busy === row.id} onClick={() => void update(row.id, "CANCELLED")} style={{ ...style, color: "#9f251d" }}>{t("Annuler")}</button>}
        </div>
      </article>)}
      {rows.length === 0 && <p style={{ padding: 28, background: "white", borderRadius: 8, color: "var(--muted)" }}>{t("Aucun engagement récurrent pour le moment.")}</p>}
    </section>
  </main>;
}
