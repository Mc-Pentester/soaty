"use client";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Scope = { id: string; title: string };
type Budget = {
  id: string; name: string; amountMinor: string; pendingMinor: string; approvedMinor: string; committedMinor: string; paidMinor: string; availableMinor: string; currency: "HTG" | "USD";
  startsAt: string; endsAt: string; scopeName: string; scopeType: "CAMPAIGN" | "PROGRAM"; expenseCount: number;
};
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string, lang: ReturnType<typeof resolveUiLanguage>) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const dateValue = (value: string, lang: ReturnType<typeof resolveUiLanguage>) => new Date(value).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT");

export default function BudgetsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [campaigns, setCampaigns] = useState<Scope[]>([]);
  const [programs, setPrograms] = useState<Scope[]>([]);
  const [scopeType, setScopeType] = useState<"CAMPAIGN" | "PROGRAM">("CAMPAIGN");
  const [scopeId, setScopeId] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"HTG" | "USD">("HTG");
  const [startsAt, setStartsAt] = useState(new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [budgetResponse, campaignResponse, programResponse] = await Promise.all([
      fetch("/api/internal/budgets", { cache: "no-store" }),
      fetch("/api/internal/campaigns", { cache: "no-store" }),
      fetch("/api/internal/programs", { cache: "no-store" }),
    ]);
    const [budgetData, campaignData, programData] = await Promise.all([
      budgetResponse.json(), campaignResponse.json(), programResponse.json(),
    ]) as [
      { budgets?: Budget[]; error?: string },
      { campaigns?: Array<{ id: string; title: string }>; error?: string },
      { programs?: Array<{ id: string; title: string }>; error?: string },
    ];
    if (!budgetResponse.ok) throw new Error(budgetData.error ?? "Chargement des budgets impossible.");
    if (!campaignResponse.ok || !programResponse.ok) throw new Error("Impossible de charger les campagnes et programmes.");
    setBudgets(budgetData.budgets ?? []);
    setCampaigns((campaignData.campaigns ?? []).map(({ id, title }) => ({ id, title })));
    setPrograms((programData.programs ?? []).map(({ id, title }) => ({ id, title })));
  }, []);

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);
  const scopes = scopeType === "CAMPAIGN" ? campaigns : programs;

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/budgets", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, amount, currency,
          campaignId: scopeType === "CAMPAIGN" ? scopeId : null,
          programId: scopeType === "PROGRAM" ? scopeId : null,
          startsAt: new Date(startsAt + "T00:00:00.000Z").toISOString(),
          endsAt: new Date(endsAt + "T23:59:59.999Z").toISOString(),
          reason,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) {
        const messages: Record<string, string> = {
          BUDGET_PERIOD_OVERLAP: "Un budget existe déjà pour cette cible, cette devise et une période qui se chevauche.",
          BUDGET_SCOPE_NOT_FOUND: "La campagne ou le programme sélectionné n’existe plus.",
          VALIDATION_ERROR: "Vérifiez les champs, les dates et le montant.",
        };
        throw new Error(messages[data.error ?? ""] ?? data.error ?? "Création du budget impossible.");
      }
      setMessage("Budget créé et inscrit au journal d’audit.");
      setName(""); setAmount(""); setReason(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>← Espace administration</a>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 34, margin: "8px 0" }}>{t("Budgets des campagnes et programmes")}</h1>
      <p style={{ color: "var(--muted)" }}>{t("Définissez une enveloppe par cible, devise et période. Le réalisé est calculé uniquement à partir des dépenses explicitement rattachées au budget.")}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Créer une enveloppe budgétaire")}</h2>
      <form onSubmit={create} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Type de cible")}<select value={scopeType} onChange={e => { setScopeType(e.target.value as "CAMPAIGN" | "PROGRAM"); setScopeId(""); }} style={field}><option value="CAMPAIGN">{t("Campagne")}</option><option value="PROGRAM">{t("Programme humanitaire")}</option></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Campagne / programme")}<select required value={scopeId} onChange={e => setScopeId(e.target.value)} style={field}><option value="">{t("Sélectionner…")}</option>{scopes.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Nom du budget")}<input required minLength={3} maxLength={160} value={name} onChange={e => setName(e.target.value)} style={field} placeholder="Ex. Fournitures scolaires" /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Montant prévu")}<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Devise")}<select value={currency} onChange={e => setCurrency(e.target.value as "HTG" | "USD")} style={field}><option value="HTG">HTG — Gourde</option><option value="USD">USD — Dollar US</option></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Début")}<input required type="date" value={startsAt} onChange={e => setStartsAt(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Fin")}<input required type="date" min={startsAt} value={endsAt} onChange={e => setEndsAt(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>{t("Motif / référence d’approbation")}<textarea required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minHeight: 72 }} /></label>
        <div><button disabled={busy || !scopeId} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : "Créer le budget"}</button></div>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 12 }}>{t("Les budgets ne sont jamais additionnés entre HTG et USD. Les périodes qui se chevauchent sont refusées pour une même cible et une même devise. Les budgets créés sont conservés dans l’audit.")}</p>
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>Suivi des enveloppes ({budgets.length})</h2>\n      <p style={{ color: "var(--muted)", fontSize: 13 }}>Les demandes en attente et les dépenses approuvées consomment le disponible. Les paiements sont affichés séparément et ne libèrent pas artificiellement le budget engagé.</p>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead><tr>{["Cible", "Devise", "Période", "Prévu", "En attente", "Approuvé", "Payé", "Engagé", "Disponible"].map(label => <th key={label} style={{ padding: 12, borderBottom: "1px solid #e2eae4" }}>{label}</th>)}</tr></thead>
          <tbody>
            {budgets.map(budget => {
              const planned = Number(budget.amountMinor); const committed = Number(budget.committedMinor);
              const remaining = Number(budget.availableMinor); const ratio = planned > 0 ? Math.round(committed / planned * 100) : 0;
              return <tr key={budget.id}>
                <td style={{ padding: 12 }}><strong>{budget.scopeName}</strong><div style={{ color: "var(--muted)", fontSize: 12 }}>{budget.scopeType === "CAMPAIGN" ? "Campagne" : "Programme"} · {budget.name}</div></td>
                <td style={{ padding: 12 }}>{budget.currency}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{dateValue(budget.startsAt, lang)} – {dateValue(budget.endsAt, lang)}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(budget.amountMinor, budget.currency, lang)}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(budget.pendingMinor, budget.currency, lang)}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(budget.approvedMinor, budget.currency, lang)}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(budget.paidMinor, budget.currency, lang)}</td>
                <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(budget.committedMinor, budget.currency, lang)}<div style={{ color: "var(--muted)", fontSize: 12 }}>{ratio}% engagé</div></td>
                <td style={{ padding: 12, whiteSpace: "nowrap", color: remaining < 0 ? "#9f251d" : ratio >= 90 ? "#9f251d" : "inherit" }}>{money(budget.availableMinor, budget.currency, lang)}{ratio >= 75 && <div style={{ color: "#9f5b12", fontSize: 12 }}>{ratio >= 100 ? "Plafond atteint" : ratio >= 90 ? "Alerte : seuil 90 %" : "Alerte : seuil 75 %"}</div>}</td>
              </tr>;
            })}
            {budgets.length === 0 && <tr><td colSpan={9} style={{ padding: 18 }}>{t("Aucun budget enregistré.")}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  </main>;
}
