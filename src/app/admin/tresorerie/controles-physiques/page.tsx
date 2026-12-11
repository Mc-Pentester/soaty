"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Account = { id: string; name: string; type: "CASH" | "BANK" | "MOBILE_MONEY"; currency: "HTG" | "USD"; active: boolean };
type CashCount = {
  id: string; countedAt: string; expectedBalanceMinor: string; countedBalanceMinor: string; differenceMinor: string; reason: string;
  account: { id: string; name: string; type: "CASH" | "MOBILE_MONEY"; currency: "HTG" | "USD" };
  recordedBy: { id: string; name: string };
};
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const localDateValue = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const date = (value: string) => new Date(value).toLocaleString("fr-HT", { dateStyle: "medium", timeStyle: "short" });
const errorText: Record<string, string> = {
  VALIDATION_ERROR: "Vérifiez le montant, la date et le motif.",
  COUNT_DATE_IN_FUTURE: "La date du comptage ne peut pas être dans le futur.",
  COUNT_DATE_NOT_AFTER_PREVIOUS: "Un comptage plus récent existe déjà pour ce compte.",
  COUNT_BEFORE_ACCOUNT_CREATION: "La date du comptage précède la création du compte.",
  TREASURY_ACCOUNT_INACTIVE: "Ce compte est inactif.",
  BANK_ACCOUNT_USES_STATEMENT_RECONCILIATION: "Les comptes bancaires utilisent le rapprochement de relevé.",
  TREASURY_CONCURRENT_UPDATE: "Un mouvement a été enregistré simultanément. Rechargez puis recommencez.",
  FORBIDDEN: "Votre rôle ne permet pas cette opération.",
};

export default function PhysicalTreasuryControlsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [counts, setCounts] = useState<CashCount[]>([]);
  const [accountId, setAccountId] = useState("");
  const [countDate, setCountDate] = useState(localDateValue(new Date()));
  const [countedBalance, setCountedBalance] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [accountsResponse, countsResponse] = await Promise.all([
      fetch("/api/internal/treasury/accounts", { cache: "no-store" }),
      fetch("/api/internal/treasury/cash-counts", { cache: "no-store" }),
    ]);
    const [accountData, countData] = await Promise.all([accountsResponse.json(), countsResponse.json()]);
    if (!accountsResponse.ok || !countsResponse.ok) throw new Error(accountData.error ?? countData.error ?? "Chargement impossible.");
    setAccounts(accountData.accounts ?? []);
    setCounts(countData.counts ?? []);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const now = new Date();
      const countedAt = countDate === localDateValue(now)
        ? now.toISOString()
        : (() => {
            const [year, month, day] = countDate.split("-").map(Number);
            return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
          })();
      const response = await fetch("/api/internal/treasury/cash-counts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, countedAt, countedBalance, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(errorText[data.error ?? ""] ?? data.error ?? "Enregistrement impossible.");
      const difference = BigInt(data.count.differenceMinor);
      setMessage(difference === 0n
        ? "Comptage enregistré : le solde physique correspond au solde théorique."
        : "Comptage enregistré avec un écart de " + money(data.count.differenceMinor, data.count.account.currency) + ". Aucun ajustement automatique n'a été effectué.");
      setCountedBalance(""); setReason("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  const selected = accounts.find(account => account.id === accountId);
  const eligible = accounts.filter(account => account.active && account.type !== "BANK");

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/tresorerie" style={{ color: "var(--muted)", textDecoration: "none" }}>← Retour à la trésorerie</a>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 32, margin: "8px 0" }}>Contrôles physiques de trésorerie</h1>
      <p style={{ color: "var(--muted)" }}>Comparez les espèces et soldes de portefeuilles mobiles réellement constatés aux soldes calculés à partir des mouvements enregistrés. Les comptes bancaires restent contrôlés par leurs relevés.</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}

    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Enregistrer un comptage</h2>
      <p style={{ color: "var(--muted)" }}>Le solde théorique est recalculé côté serveur à la date choisie, en tenant compte des ajustements, transferts, dons affectés et paiements effectués avant cette date.</p>
      <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>Compte à contrôler
          <select required value={accountId} onChange={e => setAccountId(e.target.value)} style={field}>
            <option value="">Choisir un compte…</option>
            {eligible.map(account => <option key={account.id} value={account.id}>{account.name} · {account.type === "CASH" ? "Caisse" : "Mobile money"} · {account.currency}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6 }}>Date du comptage
          <input required type="date" max={localDateValue(new Date())} value={countDate} onChange={e => setCountDate(e.target.value)} style={field}/>
        </label>
        <label style={{ display: "grid", gap: 6 }}>Solde réellement compté ({selected?.currency ?? "devise du compte"})
          <input required type="number" min="0" max="999999999999.99" step="0.01" inputMode="decimal" value={countedBalance} onChange={e => setCountedBalance(e.target.value)} style={field}/>
        </label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>Observations / motif obligatoire
          <textarea required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minHeight: 72 }} placeholder="Ex. Comptage physique de fin de journée par deux responsables."/>
        </label>
        <div><button type="submit" disabled={busy || !accountId || !countedBalance || !reason.trim()} style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : "Enregistrer le comptage"}</button></div>
      </form>
    </section>

    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Historique des contrôles ({counts.length})</h2>
      {counts.length === 0 ? <p style={{ color: "var(--muted)" }}>Aucun comptage physique enregistré.</p> :
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr>{["Date", "Compte", "Solde théorique", "Solde compté", "Écart", "Enregistré par", "Observations"].map(label => <th key={label} style={{ padding: 8, borderBottom: "1px solid #e2eae4", fontSize: 12, whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
            <tbody>{counts.map(count => {
              const variance = BigInt(count.differenceMinor);
              return <tr key={count.id}>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{date(count.countedAt)}</td>
                <td style={{ padding: 8 }}>{count.account.name} · {count.account.currency}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(count.expectedBalanceMinor, count.account.currency)}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(count.countedBalanceMinor, count.account.currency)}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap", fontWeight: 700, color: variance === 0n ? "#247a43" : "#a13c22" }}>{variance > 0n ? "+" : ""}{money(count.differenceMinor, count.account.currency)}</td>
                <td style={{ padding: 8 }}>{count.recordedBy.name}</td>
                <td style={{ padding: 8, minWidth: 180 }}>{count.reason}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
      <p style={{ color: "var(--muted)", fontSize: 12 }}>Les comptages sont conservés comme preuves de contrôle. Un écart doit être analysé et, si nécessaire, faire l'objet d'un ajustement explicite avec son propre motif et son audit. Aucun solde historique n'est modifié par un comptage.</p>
    </section>
  </main>;
}
