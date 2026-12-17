"use client";

import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type ExpenseDocument = { id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: string };
type Expense = { id: string; paidMinor: string; remainingMinor: string; budgetId?: string | null; campaignId?: string | null; programId?: string | null; campaign?: { id: string; title: string } | null; program?: { id: string; title: string } | null; description: string; amountMinor: string; currency: "HTG" | "USD"; category: string; documents: ExpenseDocument[]; approval: { status: "PENDING" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED"; decisionReason?: string | null } | null; incurredAt: string; createdAt: string };
type Payload = { expenses: Expense[]; page: number; total: number; totalPages: number };
type BudgetOption = { id: string; name: string; amountMinor: string; currency: "HTG" | "USD"; scopeName: string; campaignId?: string | null; programId?: string | null; startsAt: string; endsAt: string };
type ScopeOption = { id: string; title: string; status?: string };
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const categories = ["Transport", "Alimentation", "Éducation", "Santé", "Fournitures", "Logistique", "Communication", "Administration", "Autre"];

export default function ExpensesPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [rows, setRows] = useState<Expense[]>([]);
  const [page, setPage] = useState(1); const [total, setTotal] = useState(0); const [totalPages, setTotalPages] = useState(1);
  const [description, setDescription] = useState(""); const [amount, setAmount] = useState(""); const [currency, setCurrency] = useState<"HTG" | "USD">("HTG");
  const [category, setCategory] = useState("Transport"); const [incurredAt, setIncurredAt] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState(""); const [uploadBusyId, setUploadBusyId] = useState<string | null>(null);
  const [budgetId, setBudgetId] = useState(""); const [budgets, setBudgets] = useState<BudgetOption[]>([]);
  const [scopeKey, setScopeKey] = useState("GENERAL");
  const [campaigns, setCampaigns] = useState<ScopeOption[]>([]); const [programs, setPrograms] = useState<ScopeOption[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState(""); const [searchInput, setSearchInput] = useState(""); const [currencyFilter, setCurrencyFilter] = useState(""); const [scopeFilter, setScopeFilter] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [message, setMessage] = useState("");

  const load = useCallback(async (target: number) => {
    const params = new URLSearchParams({ page: String(target) });
    if (search) params.set("q", search); if (currencyFilter) params.set("currency", currencyFilter); if (scopeFilter) params.set("scope", scopeFilter);
    const response = await fetch("/api/internal/expenses?" + params.toString(), { cache: "no-store" });
    const data = await response.json() as Payload & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Chargement du registre impossible.");
    setRows(data.expenses); setPage(data.page); setTotal(data.total); setTotalPages(data.totalPages);
  }, [search, currencyFilter, scopeFilter]);
  useEffect(() => { let active = true; void load(page).catch(e => { if (active) setError(e instanceof Error ? e.message : "Erreur réseau."); }); return () => { active = false; }; }, [load, page]);
  useEffect(() => {
    let active = true;
    void fetch("/api/internal/budgets", { cache: "no-store" }).then(async response => response.ok ? response.json() as Promise<{ budgets: BudgetOption[] }> : null).then(data => { if (active && data) setBudgets(data.budgets); }).catch(() => undefined);
    void fetch("/api/internal/campaigns", { cache: "no-store" }).then(async response => response.ok ? response.json() as Promise<{ campaigns: ScopeOption[] }> : null).then(data => { if (active && data) setCampaigns(data.campaigns); }).catch(() => undefined);
    void fetch("/api/internal/programs", { cache: "no-store" }).then(async response => response.ok ? response.json() as Promise<{ programs: ScopeOption[] }> : null).then(data => { if (active && data) setPrograms(data.programs); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function uploadDocument(expenseId: string, file: File) {
    setUploadBusyId(expenseId); setError(""); setMessage("");
    try {
      const form = new FormData(); form.append("file", file);
      const response = await fetch("/api/internal/expenses/" + encodeURIComponent(expenseId) + "/documents", { method: "POST", body: form });
      const data = await response.json() as { error?: string };
      if (!response.ok) {
        const message = data.error === "DOCUMENT_STORAGE_NOT_CONFIGURED" ? t("Le stockage privé des justificatifs n’est pas encore configuré.") :
          data.error === "UNSUPPORTED_OR_INVALID_FILE" ? t("Format refusé : PDF, JPEG ou PNG valide uniquement.") :
          data.error === "FILE_SIZE_INVALID" || data.error === "UPLOAD_TOO_LARGE" ? t("Le fichier dépasse la limite de 10 Mo.") :
          data.error ?? "Téléversement impossible.";
        throw new Error(message);
      }
      setMessage(t("Justificatif ajouté au stockage privé."));
      await load(page);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setUploadBusyId(null); }
  }

  function beginCorrection(row: Expense) {
    setEditingId(row.id);
    setDescription(row.description);
    setAmount((Number(row.amountMinor) / 100).toFixed(2));
    setCurrency(row.currency);
    setCategory(row.category);
    setIncurredAt(new Date(row.incurredAt).toISOString().slice(0, 10));
    setBudgetId(row.budgetId ?? "");
    setScopeKey(row.campaignId ? "CAMPAIGN:" + row.campaignId : row.programId ? "PROGRAM:" + row.programId : "GENERAL");
    setReason(row.approval?.decisionReason ?? "");
    setError(""); setMessage("");
  }

  async function resubmitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/expenses/" + encodeURIComponent(editingId), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description, amount, currency, category,
          incurredAt: new Date(incurredAt + "T12:00:00.000Z").toISOString(),
          budgetId: budgetId || null,
          campaignId: scopeKey.startsWith("CAMPAIGN:") ? scopeKey.slice(9) : null,
          programId: scopeKey.startsWith("PROGRAM:") ? scopeKey.slice(8) : null,
          reason,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Correction impossible.");
      setEditingId(null); setMessage(t("Demande corrigée et soumise à nouveau pour approbation."));
      setDescription(""); setAmount(""); setReason(""); setBudgetId(""); setScopeKey("GENERAL");
      await load(page);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/expenses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        description, amount, currency, category, incurredAt: new Date(incurredAt + "T12:00:00.000Z").toISOString(),
        budgetId: budgetId || null,
        campaignId: scopeKey.startsWith("CAMPAIGN:") ? scopeKey.slice(9) : null,
        programId: scopeKey.startsWith("PROGRAM:") ? scopeKey.slice(8) : null,
        reason,
      }) });
      const data = await response.json() as { expense?: Expense; error?: string };
      if (!response.ok) throw new Error(data.error === "VALIDATION_ERROR" ? "Vérifiez les champs obligatoires et le montant." : data.error ?? "Enregistrement impossible.");
      setMessage(t("Dépense soumise à approbation. Elle ne sera comptabilisée qu’après validation.")); setDescription(""); setAmount(""); setReason(""); setBudgetId(""); setScopeKey("GENERAL"); setPage(1); await load(1);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
    <header style={{ marginTop: 12 }}><h1 style={{ fontSize: 34, margin: "8px 0" }}>{t("Registre des dépenses")}</h1><p style={{ color: "var(--muted)" }}>{t("Chaque dépense est conservée dans sa devise d’origine et accompagnée d’un motif. Les écritures ne peuvent pas être supprimées depuis ce registre.")}</p></header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Enregistrer une dépense")}</h2>
      <form onSubmit={create} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Description")}<input required minLength={3} maxLength={240} value={description} onChange={e => setDescription(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Montant")}<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Devise")}<select value={currency} onChange={e => setCurrency(e.target.value as "HTG" | "USD")} style={field}><option value="HTG">{t("HTG — Gourde")}</option><option value="USD">{t("USD — Dollar US")}</option></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Catégorie")}<select value={category} onChange={e => setCategory(e.target.value)} style={field}>{categories.map(x => <option key={x}>{x}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Date de la dépense")}<input required type="date" value={incurredAt} onChange={e => setIncurredAt(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Projet / programme concerné")}<select value={scopeKey} onChange={e => setScopeKey(e.target.value)} style={field}><option value="GENERAL">{t("Fonctionnement général / non affecté")}</option><optgroup label={t("Projets / campagnes")}>{campaigns.map(item => <option key={item.id} value={"CAMPAIGN:" + item.id}>{item.title}</option>)}</optgroup><optgroup label={t("Programmes")}>{programs.map(item => <option key={item.id} value={"PROGRAM:" + item.id}>{item.title}</option>)}</optgroup></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Budget à imputer (facultatif)")}<select value={budgetId} onChange={e => { const id = e.target.value; setBudgetId(id); const selected = budgets.find(item => item.id === id); if (selected?.campaignId) setScopeKey("CAMPAIGN:" + selected.campaignId); else if (selected?.programId) setScopeKey("PROGRAM:" + selected.programId); }} style={field}><option value="">Aucun budget</option>{budgets.filter(item => item.currency === currency && incurredAt >= item.startsAt.slice(0, 10) && incurredAt <= item.endsAt.slice(0, 10)).map(item => <option key={item.id} value={item.id}>{item.scopeName} — {item.name}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>{t("Motif de la dépense")}<textarea required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minHeight: 76 }} /></label>
        <div><button disabled={busy} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : "Enregistrer la dépense"}</button></div>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 12 }}>{t("Les montants sont stockés en unités mineures. HTG et USD ne sont jamais additionnés entre eux. Les justificatifs sont téléversés séparément dans un espace privé (PDF, JPEG ou PNG, 10 Mo maximum).")}</p>
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>Historique ({total})</h2>
      <form onSubmit={e => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()); }} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <input aria-label="Rechercher une dépense" placeholder="Rechercher une description" value={searchInput} onChange={e => setSearchInput(e.target.value)} style={field} />
        <select aria-label="Filtrer par devise" value={currencyFilter} onChange={e => { setCurrencyFilter(e.target.value); setPage(1); }} style={field}><option value="">{t("Toutes les devises")}</option><option value="HTG">HTG</option><option value="USD">USD</option></select>
        <select aria-label="Filtrer par projet ou programme" value={scopeFilter} onChange={e => { setScopeFilter(e.target.value); setPage(1); }} style={field}><option value="">{t("Tous les projets et programmes")}</option><option value="GENERAL">{t("Fonctionnement général / non affecté")}</option><optgroup label={t("Projets / campagnes")}>{campaigns.map(item => <option key={item.id} value={"CAMPAIGN:" + item.id}>{item.title}</option>)}</optgroup><optgroup label={t("Programmes")}>{programs.map(item => <option key={item.id} value={"PROGRAM:" + item.id}>{item.title}</option>)}</optgroup></select>
        <button type="submit" style={field}>{t("Rechercher")}</button>
      </form>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Date"), t("Description"), t("Projet / programme"), t("Catégorie"), t("Montant approuvé"), t("Déjà payé"), t("Reste à payer"), "Validation", t("Pièces justificatives")].map(x => <th key={x} style={{ padding: 12, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
          {rows.map(row => <tr key={row.id}>
            <td style={{ padding: 12 }}>{new Date(row.incurredAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td>
            <td style={{ padding: 12 }}>{row.description}</td>
            <td style={{ padding: 12 }}>{row.campaign?.title ?? row.program?.title ?? t("Fonctionnement général / non affecté")}</td>
            <td style={{ padding: 12 }}>{row.category}</td>
            <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(row.amountMinor, row.currency)}</td>
            <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(row.paidMinor, row.currency)}</td>
            <td style={{ padding: 12, whiteSpace: "nowrap", fontWeight: 700 }}>{money(row.remainingMinor, row.currency)}{row.approval?.status === "APPROVED" && BigInt(row.remainingMinor) > 0n && <div><a href={"/admin/tresorerie/affectations?expenseId=" + encodeURIComponent(row.id) + (lang ? "&lang=" + lang : "")} style={{ color: "var(--brand)", fontSize: 12 }}>{t("Régler cette dépense")}</a></div>}</td>
            <td style={{ padding: 12, whiteSpace: "nowrap" }}>{row.approval?.status === "APPROVED" ? t("Approuvée") : row.approval?.status === "REJECTED" ? t("Rejetée") : row.approval?.status === "CHANGES_REQUESTED" ? t("Corrections demandées") : t("En attente")}</td>
            <td style={{ padding: 12, minWidth: 230 }}>
              <div style={{ display: "grid", gap: 6 }}>
                {row.documents.map(document => <a key={document.id} href={"/api/internal/expense-documents/" + encodeURIComponent(document.id)} download style={{ overflowWrap: "anywhere" }}>{document.originalName}</a>)}
                {row.documents.length === 0 && <span>—</span>}
                {row.approval?.status === "CHANGES_REQUESTED" && <>
                  <p style={{ margin: "4px 0", color: "#8a5a00", fontSize: 12 }}>{t("Correction demandée :")} {row.approval.decisionReason}</p>
                  <button type="button" onClick={() => beginCorrection(row)} style={field}>{t("Corriger et resoumettre")}</button>
                </>}
                {editingId === row.id && <form onSubmit={resubmitCorrection} style={{ display: "grid", gap: 8, minWidth: 260, marginTop: 8 }}>
                  <label>{t("Description")}<input required minLength={3} maxLength={240} value={description} onChange={e => setDescription(e.target.value)} style={field} /></label>
                  <label>{t("Montant")}<input required type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={field} /></label>
                  <label>{t("Devise")}<select value={currency} onChange={e => setCurrency(e.target.value as "HTG" | "USD")} style={field}><option value="HTG">HTG</option><option value="USD">USD</option></select></label>
                  <label>{t("Catégorie")}<select value={category} onChange={e => setCategory(e.target.value)} style={field}>{categories.map(x => <option key={x}>{x}</option>)}</select></label>
                  <label>{t("Date de la dépense")}<input required type="date" value={incurredAt} onChange={e => setIncurredAt(e.target.value)} style={field} /></label>
                  <label>{t("Projet / programme concerné")}<select value={scopeKey} onChange={e => setScopeKey(e.target.value)} style={field}><option value="GENERAL">{t("Fonctionnement général / non affecté")}</option><optgroup label={t("Projets / campagnes")}>{campaigns.map(item => <option key={item.id} value={"CAMPAIGN:" + item.id}>{item.title}</option>)}</optgroup><optgroup label={t("Programmes")}>{programs.map(item => <option key={item.id} value={"PROGRAM:" + item.id}>{item.title}</option>)}</optgroup></select></label>
                  <label>{t("Budget à imputer (facultatif)")}<select value={budgetId} onChange={e => { const id = e.target.value; setBudgetId(id); const selected = budgets.find(item => item.id === id); if (selected?.campaignId) setScopeKey("CAMPAIGN:" + selected.campaignId); else if (selected?.programId) setScopeKey("PROGRAM:" + selected.programId); }} style={field}><option value="">Aucun budget</option>{budgets.filter(item => item.currency === currency && incurredAt >= item.startsAt.slice(0, 10) && incurredAt <= item.endsAt.slice(0, 10)).map(item => <option key={item.id} value={item.id}>{item.scopeName} — {item.name}</option>)}</select></label>
                  <label>{t("Motif des corrections")}<textarea required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} style={field} /></label>
                  <div style={{ display: "flex", gap: 8 }}><button disabled={busy} type="submit" style={{ ...field, background: "var(--brand)", color: "white" }}>{t("Resoumettre")}</button><button type="button" onClick={() => setEditingId(null)} style={field}>{t("Annuler")}</button></div>
                </form>}

                {(row.approval?.status === "PENDING" || row.approval?.status === "CHANGES_REQUESTED") && <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--brand)", cursor: uploadBusyId === row.id ? "wait" : "pointer" }}>
                  {uploadBusyId === row.id ? t("Téléversement…") : t("Ajouter un justificatif")}
                  <input type="file" accept="application/pdf,image/jpeg,image/png" disabled={uploadBusyId !== null} onChange={async e => { const input = e.currentTarget; const file = input.files?.[0]; if (file) await uploadDocument(row.id, file); input.value = ""; }} style={{ maxWidth: 150, fontSize: 11 }} />
                </label>}
              </div>
            </td>
          </tr>)}
          {rows.length === 0 && <tr><td colSpan={9} style={{ padding: 18 }}>{t("Aucune dépense enregistrée.")}</td></tr>}
        </tbody></table>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "end", marginTop: 12 }}><button disabled={page <= 1} onClick={() => setPage(x => x - 1)} style={field}>{t("Précédent")}</button><span>Page {page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage(x => x + 1)} style={field}>{t("Suivant")}</button></div>
    </section>
  </main>;
}
