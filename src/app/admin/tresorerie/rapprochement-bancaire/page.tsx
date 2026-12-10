"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Line = { id: string; direction: "CREDIT" | "DEBIT"; amountMinor: string; occurredAt: string; description: string; reference: string | null; matchedType: string | null; matchedEntryId: string | null };
type Statement = { id: string; accountId: string; periodStart: string; periodEnd: string; openingBalanceMinor: string; closingBalanceMinor: string; status: "OPEN" | "RECONCILED"; reconciledAt: string | null; account: { id: string; name: string; currency: "HTG" | "USD" }; lines: Line[] };
type Account = { id: string; name: string; currency: "HTG" | "USD"; type: "BANK" | "CASH" | "MOBILE_MONEY"; active: boolean };
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const dateValue = (v: string) => new Date(v).toISOString().slice(0, 10);

export default function BankReconciliationPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [accountId, setAccountId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [closingBalance, setClosingBalance] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [direction, setDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [lineId, setLineId] = useState("");
  const [matchedType, setMatchedType] = useState("ADJUSTMENT");
  const [matchedEntryId, setMatchedEntryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [a,s] = await Promise.all([
      fetch("/api/internal/treasury/accounts", { cache: "no-store" }),
      fetch("/api/internal/treasury/bank-reconciliation", { cache: "no-store" }),
    ]);
    const [ad,sd] = await Promise.all([a.json(),s.json()]);
    if (!a.ok || !s.ok) throw new Error(ad.error ?? sd.error ?? "Chargement impossible.");
    setAccounts((ad.accounts ?? []) as Account[]);
    setStatements((sd.statements ?? []) as Statement[]);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);
  const selected = statements.find(s => s.id === selectedId);

  async function send(body: Record<string, unknown>, method: "POST" | "PATCH" = "PATCH") {
    const response = await fetch("/api/internal/treasury/bank-reconciliation", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Opération impossible.");
    await load();
    return data;
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const data = await send({ accountId, periodStart: new Date(periodStart + "T00:00:00.000Z").toISOString(), periodEnd: new Date(periodEnd + "T23:59:59.999Z").toISOString(), openingBalance, closingBalance }, "POST"); setSelectedId(data.statement.id); setMessage("Relevé créé. Ajoutez ses lignes pour commencer le rapprochement."); }
    catch(e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  async function addLine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return; setBusy(true); setError(""); setMessage("");
    try { await send({ action: "add_line", statementId: selected.id, direction, amount, occurredAt: new Date(occurredAt + "T12:00:00.000Z").toISOString(), description, reference: reference || undefined }); setAmount(""); setDescription(""); setReference(""); setMessage("Ligne du relevé ajoutée."); }
    catch(e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  async function match(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return; setBusy(true); setError(""); setMessage("");
    try { await send({ action: "match", statementId: selected.id, lineId, matchedType, matchedEntryId }); setLineId(""); setMatchedEntryId(""); setMessage("Ligne rapprochée et opération auditée."); }
    catch(e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }
  async function finalize() {
    if (!selected) return; setBusy(true); setError(""); setMessage("");
    try { await send({ action: "finalize", statementId: selected.id }); setMessage("Rapprochement clôturé et audité."); }
    catch(e) { setError(e instanceof Error ? e.message : "Erreur réseau."); } finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/tresorerie" style={{ color: "var(--muted)", textDecoration: "none" }}>← Retour à la trésorerie</a>
    <header style={{ marginTop: 12 }}><h1 style={{ fontSize: 32, margin: "8px 0" }}>Rapprochement bancaire</h1><p style={{ color: "var(--muted)" }}>Comparez les lignes d'un relevé bancaire aux mouvements déjà inscrits dans SOATY. Ce processus ne crée ni ne modifie aucun mouvement comptable.</p></header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Nouveau relevé bancaire</h2>
      <form onSubmit={create} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>Compte bancaire<select required value={accountId} onChange={e=>setAccountId(e.target.value)} style={field}><option value="">Choisir…</option>{accounts.filter(a=>a.type==="BANK" && a.active).map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>Début de période<input required type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)} style={field}/></label>
        <label style={{ display: "grid", gap: 6 }}>Fin de période<input required type="date" value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)} style={field}/></label>
        <label style={{ display: "grid", gap: 6 }}>Solde initial<input required inputMode="decimal" value={openingBalance} onChange={e=>setOpeningBalance(e.target.value)} style={field}/></label>
        <label style={{ display: "grid", gap: 6 }}>Solde final du relevé<input required inputMode="decimal" value={closingBalance} onChange={e=>setClosingBalance(e.target.value)} style={field}/></label>
        <div style={{ alignSelf: "end" }}><button disabled={busy} style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>Créer le relevé</button></div>
      </form>
    </section>
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Relevés enregistrés</h2>
      <select value={selectedId} onChange={e=>setSelectedId(e.target.value)} style={{ ...field, width: "100%" }}><option value="">Sélectionner un relevé…</option>{statements.map(s=><option key={s.id} value={s.id}>{s.account.name} · {dateValue(s.periodStart)} → {dateValue(s.periodEnd)} · {s.status}</option>)}</select>
      {selected && <>
        <p style={{ color: "var(--muted)" }}>Compte : {selected.account.name} · {selected.account.currency} · Solde initial : {money(selected.openingBalanceMinor,selected.account.currency)} · Solde final : {money(selected.closingBalanceMinor,selected.account.currency)} · {selected.lines.filter(l=>l.matchedEntryId).length}/{selected.lines.length} lignes rapprochées.</p>
        <h3>Ajouter une ligne du relevé</h3>
        <form onSubmit={addLine} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
          <label style={{ display: "grid", gap: 5 }}>Sens<select value={direction} onChange={e=>setDirection(e.target.value as "CREDIT"|"DEBIT")} style={field}><option value="CREDIT">Crédit / entrée</option><option value="DEBIT">Débit / sortie</option></select></label>
          <label style={{ display: "grid", gap: 5 }}>Montant<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} style={field}/></label>
          <label style={{ display: "grid", gap: 5 }}>Date<input required type="date" value={occurredAt} onChange={e=>setOccurredAt(e.target.value)} style={field}/></label>
          <label style={{ display: "grid", gap: 5 }}>Description<input required value={description} onChange={e=>setDescription(e.target.value)} style={field}/></label>
          <label style={{ display: "grid", gap: 5 }}>Référence<input value={reference} onChange={e=>setReference(e.target.value)} style={field}/></label>
          <div style={{ alignSelf: "end" }}><button disabled={busy || selected.status!=="OPEN"} style={{ ...field, background: "var(--brand)", color: "white", border: 0 }}>Ajouter la ligne</button></div>
        </form>
        <h3>Rapprocher une ligne</h3>
        <form onSubmit={match} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10 }}>
          <label style={{ display: "grid", gap: 5 }}>Ligne bancaire<select required value={lineId} onChange={e=>setLineId(e.target.value)} style={field}><option value="">Choisir une ligne non rapprochée…</option>{selected.lines.filter(l=>!l.matchedEntryId).map(l=><option key={l.id} value={l.id}>{l.direction} · {money(l.amountMinor,selected.account.currency)} · {l.description}</option>)}</select></label>
          <label style={{ display: "grid", gap: 5 }}>Type de mouvement<select value={matchedType} onChange={e=>setMatchedType(e.target.value)} style={field}><option value="ADJUSTMENT">Ajustement</option><option value="TRANSFER_IN">Transfert entrant</option><option value="TRANSFER_OUT">Transfert sortant</option><option value="DONATION_ALLOCATION">Affectation de don</option><option value="EXPENSE_PAYMENT">Paiement de dépense</option></select></label>
          <label style={{ display: "grid", gap: 5 }}>ID du mouvement SOATY<input required value={matchedEntryId} onChange={e=>setMatchedEntryId(e.target.value)} style={field}/></label>
          <div style={{ alignSelf: "end" }}><button disabled={busy || selected.status!=="OPEN"} style={{ ...field, background: "var(--brand)", color: "white", border: 0 }}>Rapprocher</button></div>
        </form>
        <div style={{ overflowX: "auto", marginTop: 18 }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th align="left">Date</th><th align="left">Description</th><th align="right">Sens</th><th align="right">Montant</th><th align="left">État</th></tr></thead><tbody>{selected.lines.map(l=><tr key={l.id}><td style={{ padding: 8, borderTop: "1px solid #e5e7eb" }}>{dateValue(l.occurredAt)}</td><td style={{ padding: 8, borderTop: "1px solid #e5e7eb" }}>{l.description}</td><td style={{ padding: 8, borderTop: "1px solid #e5e7eb", textAlign: "right" }}>{l.direction}</td><td style={{ padding: 8, borderTop: "1px solid #e5e7eb", textAlign: "right" }}>{money(l.amountMinor,selected.account.currency)}</td><td style={{ padding: 8, borderTop: "1px solid #e5e7eb" }}>{l.matchedEntryId ? "Rapprochée" : "À vérifier"}</td></tr>)}</tbody></table></div>
        <button onClick={()=>void finalize()} disabled={busy || selected.status!=="OPEN" || selected.lines.length===0 || selected.lines.some(l=>!l.matchedEntryId)} style={{ ...field, marginTop: 16, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>Clôturer le rapprochement</button>
      </>}
    </section>
    <p style={{ marginTop: 18, color: "var(--muted)", fontSize: 12 }}>Une ligne ne peut être rapprochée qu'une fois et avec un mouvement du même compte, du même montant, du bon sens et de la période. La clôture exige que toutes les lignes soient rapprochées et que le solde final soit arithmétiquement exact. Aucun ajustement automatique n'est créé.</p>
  </main>;
}
