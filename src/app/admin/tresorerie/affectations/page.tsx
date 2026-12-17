"use client";


import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";

type Account = { id: string; name: string; currency: "HTG" | "USD"; balanceMinor: string; active: boolean };
type Donation = { id: string; receiptNumber: string; finalReceiptNumber: string | null; amountMinor: string; allocatedMinor: string; remainingMinor: string; currency: "HTG" | "USD"; channel: string; status?: string; donor: { name: string } | null; campaign: { title: string } | null };
type Expense = { id: string; description: string; amountMinor: string; paidMinor: string; remainingMinor: string; currency: "HTG" | "USD" };
const field: CSSProperties = { padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", minWidth: 0 };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
const today = () => new Date().toISOString().slice(0, 10);

export default function TreasuryPostingsPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [donationId, setDonationId] = useState("");
  const [donationAccountId, setDonationAccountId] = useState("");
  const [donationAmount, setDonationAmount] = useState("");
  const [allocationDate, setAllocationDate] = useState(today());
  const [allocationReason, setAllocationReason] = useState("");
  const [expenseId, setExpenseId] = useState(() => searchParams.get("expenseId") ?? "");
  const [expenseAccountId, setExpenseAccountId] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentReason, setPaymentReason] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [a, al, p] = await Promise.all([
      fetch("/api/internal/treasury/accounts", { cache: "no-store" }),
      fetch("/api/internal/treasury/donation-allocations", { cache: "no-store" }),
      fetch("/api/internal/treasury/expense-payments", { cache: "no-store" }),
    ]);
    const [ad, ald, pd] = await Promise.all([a.json(), al.json(), p.json()]);
    for (const [response, data] of [[a, ad], [al, ald], [p, pd]] as const) {
      if (!response.ok) throw new Error(data.error ?? "Chargement impossible.");
    }
    setAccounts((ad.accounts ?? []) as Account[]);
    setDonations((ald.unallocatedDonations ?? []) as Donation[]);
    setExpenses((pd.approvedExpenses ?? []) as Expense[]);
  }, []);
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Erreur réseau.")); }, [load]);

  const donation = donations.find(x => x.id === donationId);
  const expense = expenses.find(x => x.id === expenseId);
  const donationAllocated = donation ? BigInt(donation.allocatedMinor) : 0n;
  const expensePaid = expense ? BigInt(expense.paidMinor) : 0n;
  const donationRemaining = donation ? BigInt(donation.remainingMinor) : 0n;
  const expenseRemaining = expense ? BigInt(expense.remainingMinor) : 0n;
  const selectedDonationAccount = accounts.find(x => x.id === donationAccountId);
  const selectedExpenseAccount = accounts.find(x => x.id === expenseAccountId);

  async function submit(event: FormEvent<HTMLFormElement>, kind: "donation" | "expense") {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const isDonation = kind === "donation";
      const response = await fetch(isDonation ? "/api/internal/treasury/donation-allocations" : "/api/internal/treasury/expense-payments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isDonation ? {
          donationId, accountId: donationAccountId, amount: donationAmount,
          allocatedAt: new Date(allocationDate + "T12:00:00.000Z").toISOString(), reason: allocationReason,
        } : {
          expenseId, accountId: expenseAccountId, amount: expenseAmount,
          paidAt: new Date(paymentDate + "T12:00:00.000Z").toISOString(), reason: paymentReason, reference: paymentReference || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Enregistrement impossible.");
      if (isDonation) { setDonationAmount(""); setAllocationReason(""); setMessage("Affectation du don enregistrée et auditée."); }
      else { setExpenseAmount(""); setPaymentReason(""); setPaymentReference(""); setMessage("Paiement de dépense enregistré et audité."); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur réseau."); }
    finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/tresorerie" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Retour à la trésorerie")}</a>
    <header style={{ marginTop: 12 }}>
      <h1 style={{ fontSize: 32, margin: "8px 0" }}>{t("Affectations et paiements")}</h1>
      <p style={{ color: "var(--muted)" }}>{t("Rattachez les dons validés aux comptes qui les détiennent et consignez les paiements réels des dépenses approuvées.")}</p>
    </header>
    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Dons validés restant à affecter")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Vue des 100 derniers dons validés. Le montant restant est calculé sur toutes les affectations enregistrées pour chaque don.")}</p>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{["Reçu", "Donateur", "Campagne", "Devise", "Canal", "Montant reçu", "Déjà affecté", "Reste à affecter"].map(x => <th key={x} style={{ padding: 9, borderBottom: "1px solid #e2eae4" }}>{t(x)}</th>)}</tr></thead><tbody>{donations.map(d => <tr key={d.id}><td style={{ padding: 9 }}>{d.finalReceiptNumber ?? d.receiptNumber}</td><td style={{ padding: 9 }}>{d.donor?.name ?? "Anonyme"}</td><td style={{ padding: 9 }}>{d.campaign?.title ?? t("Fonds général")}</td><td style={{ padding: 9 }}>{d.currency}</td><td style={{ padding: 9 }}>{d.channel}</td><td style={{ padding: 9 }}>{money(d.amountMinor, d.currency)}</td><td style={{ padding: 9 }}>{money(d.allocatedMinor, d.currency)}</td><td style={{ padding: 9, fontWeight: 700 }}>{money(d.remainingMinor, d.currency)}</td></tr>)}{donations.length === 0 && <tr><td colSpan={8} style={{ padding: 12 }}>{t("Aucun don validé en attente d’affectation.")}</td></tr>}</tbody></table></div>
    </section>
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Affecter un don confirmé")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Seuls les dons VALIDATED sont acceptés. Une affectation peut être répartie entre plusieurs comptes, sans dépasser le montant du don.")}</p>
      <form onSubmit={e => void submit(e, "donation")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Don validé")}<select required value={donationId} onChange={e => setDonationId(e.target.value)} style={field}><option value="">{t("Choisir un don…")}</option>{donations.map(d => <option key={d.id} value={d.id}>{d.finalReceiptNumber ?? d.receiptNumber} · {d.donor?.name ?? "Donateur"} · {money(d.amountMinor, d.currency)}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Compte de destination")}<select required value={donationAccountId} onChange={e => setDonationAccountId(e.target.value)} style={field}><option value="">{t("Choisir un compte…")}</option>{accounts.filter(a => a.active && (!donation || a.currency === donation.currency)).map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Montant à affecter")}<input required type="number" min="0.01" step="0.01" value={donationAmount} onChange={e => setDonationAmount(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Date d’affectation")}<input required type="date" value={allocationDate} onChange={e => setAllocationDate(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>Motif<textarea required minLength={3} maxLength={500} value={allocationReason} onChange={e => setAllocationReason(e.target.value)} style={{ ...field, minHeight: 64 }} /></label>
        {donation && <p style={{ gridColumn: "1 / -1", margin: 0, color: "var(--muted)" }}>Montant du don : {money(donation.amountMinor, donation.currency)} · Déjà affecté : {money(donationAllocated.toString(), donation.currency)} · Reste exact : {money(donationRemaining.toString(), donation.currency)}</p>}
        <div><button disabled={busy || !donation || !selectedDonationAccount || selectedDonationAccount.currency !== donation.currency || donationRemaining <= 0n} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : t("Enregistrer l’affectation")}</button></div>
      </form>
    </section>
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Enregistrer un paiement de dépense")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("La dépense doit être approuvée et le compte doit disposer d’un solde suffisant. Les paiements partiels sont autorisés.")}</p>
      <form onSubmit={e => void submit(e, "expense")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Dépense approuvée")}<select required value={expenseId} onChange={e => setExpenseId(e.target.value)} style={field}><option value="">{t("Choisir une dépense…")}</option>{expenses.map(x => <option key={x.id} value={x.id}>{x.description} · {t("Reste à payer")} : {money(x.remainingMinor, x.currency)}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Compte de paiement")}<select required value={expenseAccountId} onChange={e => setExpenseAccountId(e.target.value)} style={field}><option value="">{t("Choisir un compte…")}</option>{accounts.filter(a => a.active && (!expense || a.currency === expense.currency)).map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency} ({money(a.balanceMinor, a.currency)})</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Montant payé")}<input required type="number" min="0.01" step="0.01" value={expenseAmount} onChange={e => setExpenseAmount(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Date du paiement")}<input required type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Référence (facultative)")}<input maxLength={100} value={paymentReference} onChange={e => setPaymentReference(e.target.value)} style={field} /></label>
        <label style={{ display: "grid", gap: 6, gridColumn: "1 / -1" }}>Motif<textarea required minLength={3} maxLength={500} value={paymentReason} onChange={e => setPaymentReason(e.target.value)} style={{ ...field, minHeight: 64 }} /></label>
        {expense && <p style={{ gridColumn: "1 / -1", margin: 0, color: "var(--muted)" }}>Montant approuvé : {money(expense.amountMinor, expense.currency)} · Déjà payé (historique complet) : {money(expensePaid.toString(), expense.currency)} · Reste exact : {money(expenseRemaining.toString(), expense.currency)}</p>}
        <div><button disabled={busy || !expense || !selectedExpenseAccount || selectedExpenseAccount.currency !== expense.currency || expenseRemaining <= 0n} type="submit" style={{ ...field, background: "var(--brand)", color: "white", border: 0, fontWeight: 700 }}>{busy ? "Enregistrement…" : t("Enregistrer le paiement")}</button></div>
      </form>
    </section>
    <section style={{ marginTop: 20, padding: 22, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Dépenses approuvées restant à payer")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Cette liste est synchronisée avec le registre des dépenses. Les montants payés et restants sont calculés sur l’historique complet des paiements.")}</p>
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr>{[t("Dépense"), t("Montant approuvé"), t("Déjà payé"), t("Reste à payer")].map(x => <th key={x} style={{ padding: 9, borderBottom: "1px solid #e2eae4" }}>{x}</th>)}</tr></thead><tbody>
        {expenses.map(x => <tr key={x.id}><td style={{ padding: 9 }}>{x.description}</td><td style={{ padding: 9 }}>{money(x.amountMinor, x.currency)}</td><td style={{ padding: 9 }}>{money(x.paidMinor, x.currency)}</td><td style={{ padding: 9, fontWeight: 700 }}>{money(x.remainingMinor, x.currency)}</td></tr>)}
        {expenses.length === 0 && <tr><td colSpan={4} style={{ padding: 12 }}>{t("Aucune dépense approuvée en attente de paiement.")}</td></tr>}
      </tbody></table></div>
    </section>
    <p style={{ marginTop: 18, color: "var(--muted)", fontSize: 12 }}>{t("Les affectations augmentent le solde de trésorerie, les paiements le diminuent. Ils ne créent ni ne modifient les dons, les approbations ou les dépenses comptables. Chaque mouvement est immuable et journalisé. Le serveur recalcule le cumul complet avant chaque écriture.")}</p>
  </main>;
}
