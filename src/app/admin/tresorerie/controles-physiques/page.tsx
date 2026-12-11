"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { Fragment, useCallback, useEffect, useState, type FormEvent } from "react";

type Account = { id: string; name: string; type: "CASH" | "BANK" | "MOBILE_MONEY"; currency: "HTG" | "USD"; active: boolean };
type CashCount = {
  id: string; countedAt: string; expectedBalanceMinor: string; countedBalanceMinor: string; differenceMinor: string; reason: string;
  account: { id: string; name: string; type: "CASH" | "MOBILE_MONEY"; currency: "HTG" | "USD" };
  recordedBy: { id: string; name: string };
  resolution: null | {
    id: string; status: "EXPLAINED_NO_ADJUSTMENT" | "ADJUSTMENT_RECORDED"; explanation: string; reviewedAt: string;
    reviewedBy: { id: string; name: string };
    adjustment: null | { reference: string | null; direction: "INCREASE" | "DECREASE"; amountMinor: string };
  };
};
const field = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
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
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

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

  async function resolveCount(event: FormEvent<HTMLFormElement>, countId: string) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData(event.currentTarget);
      const explanation = String(form.get("explanation") ?? "");
      const adjustmentReference = String(form.get("adjustmentReference") ?? "").trim();
      const response = await fetch(`/api/internal/treasury/cash-counts/${encodeURIComponent(countId)}/resolution`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explanation, ...(adjustmentReference ? { adjustmentReference } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) {
        const messages: Record<string, string> = {
          CASH_COUNT_ALREADY_RESOLVED: t("Cet écart a déjà été traité."),
          CASH_COUNT_ADJUSTMENT_NOT_FOUND: t("Aucun ajustement ne correspond à cette référence pour ce compte."),
          CASH_COUNT_ADJUSTMENT_REFERENCE_AMBIGUOUS: t("Cette référence désigne plusieurs ajustements sur ce compte."),
          CASH_COUNT_ADJUSTMENT_MISMATCH: "L'ajustement doit correspondre exactement au sens et au montant de l'écart, et être daté après le comptage.",
          CASH_COUNT_HAS_NO_VARIANCE: t("Ce comptage ne présente aucun écart."),
          FORBIDDEN: "Votre rôle ne permet pas cette opération.",
        };
        throw new Error(messages[data.error ?? ""] ?? data.error ?? "Traitement impossible.");
      }
      setMessage(data.resolution.status === "ADJUSTMENT_RECORDED"
        ? t("Écart traité et relié à l'ajustement explicite correspondant.")
        : t("Écart justifié et clôturé sans mouvement comptable."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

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
        ? t("Comptage enregistré : le solde physique correspond au solde théorique.")
        : "Comptage enregistré avec un écart de " + money(data.count.differenceMinor, data.count.account.currency) + ". Aucun ajustement automatique n'a été effectué.");
      setCountedBalance(""); setReason("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  const selected = accounts.find(account => account.id === accountId);
  const eligible = accounts.filter(account => account.active && account.type !== "BANK");

  return <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/tresorerie" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Retour à la trésorerie")}</a>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 32, margin: "8px 0" }}>{t("Contrôles physiques de trésorerie")}</h1>
      <p style={{ color: "var(--muted)" }}>{t("Comparez les espèces et soldes de portefeuilles mobiles réellement constatés aux soldes calculés à partir des mouvements enregistrés. Les comptes bancaires restent contrôlés par leurs relevés.")}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}

    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Enregistrer un comptage")}</h2>
      <p style={{ color: "var(--muted)" }}>{t("Le solde théorique est recalculé côté serveur à la date choisie, en tenant compte des ajustements, transferts, dons affectés et paiements effectués avant cette date.")}</p>
      <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>Compte à contrôler
          <select required value={accountId} onChange={e => setAccountId(e.target.value)} style={field}>
            <option value="">{t("Choisir un compte…")}</option>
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
      {counts.length === 0 ? <p style={{ color: "var(--muted)" }}>{t("Aucun comptage physique enregistré.")}</p> :
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr>{[t("Date"), "Compte", t("Solde théorique"), t("Solde compté"), t("Écart"), t("Enregistré par"), "Observations"].map(label => <th key={label} style={{ padding: 8, borderBottom: "1px solid #e2eae4", fontSize: 12, whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
            <tbody>{counts.map(count => {
              const variance = BigInt(count.differenceMinor);
              return <Fragment key={count.id}><tr>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{date(count.countedAt)}</td>
                <td style={{ padding: 8 }}>{count.account.name} · {count.account.currency}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(count.expectedBalanceMinor, count.account.currency)}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(count.countedBalanceMinor, count.account.currency)}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap", fontWeight: 700, color: variance === 0n ? "#247a43" : "#a13c22" }}>{variance > 0n ? "+" : ""}{money(count.differenceMinor, count.account.currency)}</td>
                <td style={{ padding: 8 }}>{count.recordedBy.name}</td>
                <td style={{ padding: 8, minWidth: 180 }}>{count.reason}</td>
              </tr>
              {variance !== 0n && <tr key={count.id + "-resolution"}>
                <td colSpan={7} style={{ padding: 12, background: "#f8faf8", borderBottom: "1px solid #e2eae4" }}>
                  {count.resolution ? <div>
                    <strong>{count.resolution.status === "ADJUSTMENT_RECORDED" ? t("Ajustement enregistré") : t("Écart justifié sans ajustement")}</strong>
                    <p style={{ margin: "6px 0" }}>{count.resolution.explanation}</p>
                    <small style={{ color: "var(--muted)" }}>Traité par {count.resolution.reviewedBy.name} · {date(count.resolution.reviewedAt)}
                      {count.resolution.adjustment ? ` · Référence ${count.resolution.adjustment.reference ?? "non renseignée"} · ${count.resolution.adjustment.direction === "INCREASE" ? "Augmentation" : "Diminution"} ${money(count.resolution.adjustment.amountMinor, count.account.currency)}` : ""}
                    </small>
                  </div> : <form onSubmit={event => resolveCount(event, count.id)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10, alignItems: "end" }}>
                    <label style={{ display: "grid", gap: 5 }}>Décision / justification (10 à 1 000 caractères)
                      <textarea name="explanation" required minLength={10} maxLength={1000} style={{ ...field, minHeight: 64 }} placeholder="Résultat de l'enquête, pièces vérifiées et décision retenue."/>
                    </label>
                    <label style={{ display: "grid", gap: 5 }}>Référence de l'ajustement existant (facultatif)
                      <input name="adjustmentReference" maxLength={100} style={field} placeholder="À renseigner après l'ajustement explicite"/>
                    </label>
                    <button type="submit" disabled={busy} style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : t("Clôturer l'écart")}</button>
                    <small style={{ gridColumn: "1 / -1", color: "var(--muted)" }}>{t("Sans référence, l'écart est clôturé comme justifié sans mouvement. Avec une référence, le système vérifie que l'ajustement du même compte correspond exactement au montant et au sens de l'écart. Aucun ajustement n'est créé ici.")}</small>
                  </form>}
                </td>
              </tr>}</Fragment>;
            })}</tbody>
          </table>
        </div>}
      <p style={{ color: "var(--muted)", fontSize: 12 }}>{t("Les comptages sont conservés comme preuves de contrôle. Un écart doit être analysé et, si nécessaire, faire l'objet d'un ajustement explicite avec son propre motif et son audit. Aucun solde historique n'est modifié par un comptage.")}</p>
    </section>
  </main>;
}
