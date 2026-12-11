"use client";

import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Adjustment = { id: string; direction: "INCREASE" | "DECREASE"; amountMinor: string; occurredAt: string; reason: string; reference: string | null };
type Transfer = { id: string; fromAccount: { id: string; name: string; currency: "HTG" | "USD" }; toAccount: { id: string; name: string; currency: "HTG" | "USD" }; amountMinor: string; occurredAt: string; reason: string; reference: string | null };
type Account = { id: string; name: string; type: "CASH" | "BANK" | "MOBILE_MONEY"; currency: "HTG" | "USD"; openingBalanceMinor: string; balanceMinor: string; active: boolean; recentAdjustments: Adjustment[] };
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const accountTypes = { CASH: "Caisse", BANK: "Compte bancaire", MOBILE_MONEY: "Portefeuille mobile" };
const errorText: Record<string, string> = {
  VALIDATION_ERROR: "Vérifiez les champs et le montant saisi.",
  TREASURY_ACCOUNT_INACTIVE: "Ce compte est inactif.",
  TREASURY_ACCOUNT_NOT_FOUND: "Ce compte n’existe plus.",
  TREASURY_CURRENCY_MISMATCH: "Les deux comptes doivent utiliser la même devise.",
  TRANSFER_ACCOUNTS_MUST_DIFFER: "Choisissez deux comptes différents.",
  TREASURY_CONCURRENT_UPDATE: "Le solde a changé. Rechargez puis réessayez.",
  INSUFFICIENT_TREASURY_BALANCE: "Le solde disponible est insuffisant pour cette sortie.",
  FORBIDDEN: "Votre rôle ne permet pas cette opération.",
};

export default function TreasuryPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [transferReason, setTransferReason] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<Account["type"]>("CASH");
  const [currency, setCurrency] = useState<"HTG" | "USD">("HTG");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [createReason, setCreateReason] = useState("");
  const [direction, setDirection] = useState<"INCREASE" | "DECREASE">("INCREASE");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/internal/treasury/accounts", { cache: "no-store" });
    const data = await response.json() as { accounts?: Account[]; error?: string };
    if (!response.ok) throw new Error(errorText[data.error ?? ""] ?? data.error ?? "Chargement impossible.");
    setAccounts(data.accounts ?? []);
    const transferResponse = await fetch("/api/internal/treasury/transfers", { cache: "no-store" });
    const transferData = await transferResponse.json() as { transfers?: Transfer[]; error?: string };
    if (!transferResponse.ok) throw new Error(errorText[transferData.error ?? ""] ?? transferData.error ?? "Chargement des transferts impossible.");
    setTransfers(transferData.transfers ?? []);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/treasury/accounts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, currency, openingBalance, reason: createReason }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(errorText[data.error ?? ""] ?? data.error ?? "Création impossible.");
      setName(""); setOpeningBalance("0"); setCreateReason("");
      setMessage(t("Compte créé et événement inscrit au journal d’audit.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  async function createTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/treasury/transfers", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAccountId, toAccountId, amount: transferAmount,
          occurredAt: new Date(transferDate + "T12:00:00.000Z").toISOString(),
          reason: transferReason, reference: transferReference || undefined,
        }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(errorText[data.error ?? ""] ?? data.error ?? "Transfert impossible.");
      setTransferAmount(""); setTransferReason(""); setTransferReference("");
      setMessage(t("Transfert enregistré : débit et crédit inscrits dans un seul mouvement audité."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  async function adjust(event: FormEvent<HTMLFormElement>, accountId: string) {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); setAdjustingId(accountId);
    try {
      const response = await fetch("/api/internal/treasury/accounts/" + encodeURIComponent(accountId) + "/adjustments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, amount, occurredAt: new Date(occurredAt + "T12:00:00.000Z").toISOString(), reason, reference: reference || undefined }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(errorText[data.error ?? ""] ?? data.error ?? "Ajustement impossible.");
      setAmount(""); setReason(""); setReference("");
      setMessage(t("Ajustement enregistré sans modifier les dons ni les dépenses.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); setAdjustingId(null); }
  }

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
    <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 10 }}><a href="/admin/tresorerie/controles-physiques" style={{ ...field, display: "inline-block", textDecoration: "none", color: "var(--brand)", fontWeight: 700 }}>Contrôles physiques des caisses et portefeuilles →</a><a href="/admin/tresorerie/rapprochement-bancaire" style={{ ...field, display: "inline-block", textDecoration: "none", color: "var(--brand)", fontWeight: 700 }}>Rapprochement bancaire →</a></div>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 34, margin: "8px 0" }}>{t("Trésorerie")}</h1>
      <p style={{ color: "var(--muted)" }}>{t("Suivez les caisses, comptes bancaires et portefeuilles mobiles. Les soldes sont tenus séparément par devise.")}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Ouvrir un compte de trésorerie")}</h2>
      <form onSubmit={createAccount} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Nom du compte")}<input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} style={field} placeholder={t("Ex. Caisse principale")} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Type")}<select value={type} onChange={e => setType(e.target.value as Account["type"])} style={field}><option value="CASH">{t("Caisse")}</option><option value="BANK">{t("Compte bancaire")}</option><option value="MOBILE_MONEY">{t("Portefeuille mobile")}</option></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Devise")}<select value={currency} onChange={e => setCurrency(e.target.value as "HTG" | "USD")} style={field}><option value="HTG">{t("HTG — Gourde")}</option><option value="USD">{t("USD — Dollar US")}</option></select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Solde d’ouverture")}<input required type="number" min="0" max="999999999999.99" step="0.01" value={openingBalance} onChange={e => setOpeningBalance(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>{t("Motif / référence de l’ouverture")}<textarea required minLength={3} maxLength={500} value={createReason} onChange={e => setCreateReason(e.target.value)} style={{ ...field, minHeight: 68 }} /></label>
        <div><button disabled={busy} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : t("Créer le compte")}</button></div>
      </form>
    </section>
    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Transférer entre deux comptes")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Les transferts sont autorisés uniquement entre comptes actifs de même devise. Le solde source est contrôlé avant validation.")}</p>
      <form onSubmit={createTransfer} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Compte source")}<select required value={fromAccountId} onChange={e => setFromAccountId(e.target.value)} style={field}><option value="">{t("Choisir…")}</option>{accounts.filter(a => a.active).map(a => <option key={a.id} value={a.id}>{a.name} — {a.currency} ({money(a.balanceMinor, a.currency)})</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Compte destinataire")}<select required value={toAccountId} onChange={e => setToAccountId(e.target.value)} style={field}><option value="">{t("Choisir…")}</option>{accounts.filter(a => a.active && a.id !== fromAccountId && (!fromAccountId || a.currency === accounts.find(x => x.id === fromAccountId)?.currency)).map(a => <option key={a.id} value={a.id}>{a.name} — {a.currency}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Montant")}<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={transferAmount} onChange={e => setTransferAmount(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Date du transfert")}<input required type="date" value={transferDate} onChange={e => setTransferDate(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>{t("Motif obligatoire")}<textarea required minLength={3} maxLength={500} value={transferReason} onChange={e => setTransferReason(e.target.value)} style={{ ...field, minHeight: 64 }} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Référence (facultative)")}<input maxLength={100} value={transferReference} onChange={e => setTransferReference(e.target.value)} style={field} /></label>
        <div style={{ alignSelf: "end" }}><button disabled={busy || !fromAccountId || !toAccountId || fromAccountId === toAccountId} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : t("Enregistrer le transfert")}</button></div>
      </form>
    </section>
    <section style={{ marginTop: 22, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Historique des transferts")}</h2>
      {transfers.length === 0 ? <p style={{ color: "var(--muted)" }}>{t("Aucun transfert enregistré.")}</p> :
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Date"), t("Compte source"), t("Compte destinataire"), t("Montant"), "Motif", t("Référence")].map(x => <th key={x} style={{ padding: 8, borderBottom: "1px solid #e2eae4", fontSize: 12 }}>{x}</th>)}</tr></thead><tbody>
          {transfers.map(t => <tr key={t.id}><td style={{ padding: 8, whiteSpace: "nowrap" }}>{new Date(t.occurredAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td><td style={{ padding: 8 }}>{t.fromAccount.name}</td><td style={{ padding: 8 }}>{t.toAccount.name}</td><td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(t.amountMinor, t.fromAccount.currency)}</td><td style={{ padding: 8 }}>{t.reason}</td><td style={{ padding: 8 }}>{t.reference ?? "—"}</td></tr>)}
        </tbody></table></div>}
      <p style={{ color: "var(--muted)", fontSize: 12 }}>{t("Les transferts sont des mouvements internes : ils ne sont jamais comptabilisés comme dons ou dépenses.")}</p>
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>Comptes et soldes ({accounts.length})</h2>
      <div style={{ display: "grid", gap: 14 }}>
        {accounts.map(account => <article key={account.id} style={{ padding: 20, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
            <div><h3 style={{ margin: "0 0 5px" }}>{account.name}</h3><span style={{ color: "var(--muted)", fontSize: 13 }}>{accountTypes[account.type]} · {account.currency} · {account.active ? t("Actif") : t("Inactif")}</span></div>
            <div style={{ textAlign: "right" }}><strong style={{ fontSize: 24 }}>{money(account.balanceMinor, account.currency)}</strong><div style={{ color: "var(--muted)", fontSize: 12 }}>Ouverture : {money(account.openingBalanceMinor, account.currency)}</div></div>
          </div>
          {account.active && <details style={{ marginTop: 16 }}>
            <summary style={{ cursor: "pointer", fontWeight: 650 }}>{t("Enregistrer un ajustement de solde")}</summary>
            <form onSubmit={e => void adjust(e, account.id)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, marginTop: 12 }}>
              <label style={{ display: "grid", gap: 5 }}>{t("Sens")}<select value={direction} onChange={e => setDirection(e.target.value as typeof direction)} style={field}><option value="INCREASE">{t("Augmentation")}</option><option value="DECREASE">{t("Diminution")}</option></select></label>
              <label style={{ display: "grid", gap: 5 }}>{t("Montant")}<input required type="number" min="0.01" max="999999999999.99" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} style={field} /></label>
              <label style={{ display: "grid", gap: 5 }}>{t("Date")}<input required type="date" value={occurredAt} onChange={e => setOccurredAt(e.target.value)} style={field} /></label>
              <label style={{ display: "grid", gap: 5 }}>{t("Référence (facultative)")}<input maxLength={100} value={reference} onChange={e => setReference(e.target.value)} style={field} /></label>
              <label style={{ display: "grid", gap: 5, gridColumn: "1 / -1" }}>{t("Motif obligatoire")}<textarea required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minHeight: 64 }} /></label>
              <div><button disabled={busy} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy && adjustingId === account.id ? "Enregistrement…" : t("Enregistrer l’ajustement")}</button></div>
            </form>
          </details>}
          <div style={{ marginTop: 14, overflowX: "auto" }}>
            <strong style={{ fontSize: 13 }}>Derniers ajustements</strong>
            {account.recentAdjustments.length === 0 ? <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Aucun ajustement enregistré.")}</p> :
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", marginTop: 6 }}><thead><tr>{[t("Date"), t("Mouvement"), t("Montant"), "Motif", t("Référence")].map(x => <th key={x} style={{ padding: 8, borderBottom: "1px solid #e2eae4", fontSize: 12 }}>{x}</th>)}</tr></thead><tbody>
                {account.recentAdjustments.map(entry => <tr key={entry.id}><td style={{ padding: 8, whiteSpace: "nowrap" }}>{new Date(entry.occurredAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</td><td style={{ padding: 8 }}>{entry.direction === "INCREASE" ? t("Entrée") : t("Sortie")}</td><td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(entry.amountMinor, account.currency)}</td><td style={{ padding: 8 }}>{entry.reason}</td><td style={{ padding: 8 }}>{entry.reference ?? "—"}</td></tr>)}
              </tbody></table>}
          </div>
        </article>)}
        {accounts.length === 0 && <p style={{ padding: 18, background: "white", borderRadius: 10 }}>{t("Aucun compte de trésorerie enregistré.")}</p>}
      </div>
    </section>
    <p style={{ marginTop: 20, color: "var(--muted)", fontSize: 12 }}>{t("Important : les ajustements constituent un registre de contrôle des soldes. Ils ne créent pas de dons, ne valident pas de paiements et ne modifient pas les dépenses ni les rapports de revenus. Les transferts entre comptes et le rapprochement bancaire feront l’objet d’une sous-phase dédiée.")}</p>
  </main>;
}
