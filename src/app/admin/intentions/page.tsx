"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Intent = { id: string; name: string; email: string | null; phone: string | null; amountMinor: string; currency: "HTG" | "USD"; message: string | null; status: "OPEN" | "CONTACTED" | "CLOSED" | "PAID"; createdAt: string; campaign: { id: string; title: string } | null };
const money = (minor: string, currency: string, lang: ReturnType<typeof resolveUiLanguage>) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const style = { padding: "9px 11px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", font: "inherit" };

export default function DonationIntentsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [rows, setRows] = useState<Intent[]>([]);
  const [status, setStatus] = useState("OPEN");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/internal/donation-intents?status=" + status, { cache: "no-store" });
    const data = await response.json() as { intents?: Intent[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Chargement impossible.");
    setRows(data.intents ?? []);
  }, [status]);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);
  async function update(id: string, next: Intent["status"]) {
    setBusy(id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/donation-intents", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: next }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Mise à jour impossible.");
      setMessage(t("Statut de la demande mis à jour.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(""); }
  }
  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a><h1 style={{ fontSize: 32, margin: "12px 0 4px" }}>{t("Intentions de contribution")}</h1><p style={{ color: "var(--muted)" }}>{t("Les demandes ouvertes ne sont pas des dons encaissés. Seules les confirmations du prestataire créent automatiquement un don validé.")}</p></div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={style}>{t("Déconnexion")}</button>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 22, display: "flex", gap: 12, alignItems: "center" }}>
      <label htmlFor="intent-status">{t("Afficher")}</label><select id="intent-status" value={status} onChange={e => setStatus(e.target.value)} style={style}><option value="OPEN">{t("Nouvelles")}</option><option value="CONTACTED">{t("Contactées")}</option><option value="CLOSED">{t("Clôturées")}</option><option value="PAID">{t("Payées")}</option></select>
      <span style={{ color: "var(--muted)", fontSize: 12 }}>{rows.length} demande(s)</span>
    </section>
    <section style={{ marginTop: 14, display: "grid", gap: 12 }}>
      {rows.map(row => <article key={row.id} style={{ background: "white", border: "1px solid #e2eae4", borderRadius: 10, padding: 18, display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 16 }}>
        <div><div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}><strong>{row.name}</strong><strong>{money(row.amountMinor, row.currency, lang)}</strong><span style={{ color: "var(--muted)", fontSize: 12 }}>{new Date(row.createdAt).toLocaleString("fr-HT")}</span></div>
          <p style={{ margin: "8px 0", fontSize: 13 }}>{row.email ?? "—"} · {row.phone ?? "—"}</p><p style={{ margin: "4px 0", fontSize: 12, color: "var(--muted)" }}>Campagne : {row.campaign?.title ?? t("Fonds général")}</p>
          {row.message && <p style={{ margin: "8px 0 0", fontSize: 13, whiteSpace: "pre-wrap" }}>{row.message}</p>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 130 }}>
          {row.status === "OPEN" && <button disabled={busy === row.id} onClick={() => void update(row.id, "CONTACTED")} style={{ ...style, background: "#edf1e8" }}>{t("Marquer contactée")}</button>}
          {row.status !== "CLOSED" && row.status !== "PAID" && <button disabled={busy === row.id} onClick={() => void update(row.id, "CLOSED")} style={style}>{t("Clôturer")}</button>}
          {row.status === "CONTACTED" && <span style={{ fontSize: 11, color: "var(--muted)" }}>{t("Contact effectué")}</span>}
          {row.status === "CLOSED" && <span style={{ fontSize: 11, color: "var(--muted)" }}>{t("Clôturée")}</span>}
          {row.status === "PAID" && <span style={{ fontSize: 11, color: "var(--muted)" }}>{t("Paiement confirmé")}</span>}
        </div>
      </article>)}
      {rows.length === 0 && <p style={{ padding: 30, background: "white", borderRadius: 8, color: "var(--muted)" }}>{t("Aucune demande dans cette catégorie.")}</p>}
    </section>
  </main>;
}
