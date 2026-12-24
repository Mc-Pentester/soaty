"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { adminFormText } from "@/lib/admin-form-language";
import { resolveUiLanguage } from "@/lib/ui-language";

type Beneficiary = {
  id: string; reference: string; name: string; ageBand: string;
  giving: { HTG: string; USD: string; count: number };
  _count: { recurringDonations: number; donationIntents: number; donations: number };
};
type Assignment = { id: string; reference: string; name: string; email: string | null; phone: string | null;
  amountMinor: string; currency: "HTG" | "USD"; status: string; createdAt: string;
  beneficiary?: Pick<Beneficiary, "id" | "reference" | "name" | "ageBand"> | null;
  channel?: string;
  frequency?: "MONTHLY" | "QUARTERLY" | "YEARLY"; nextDueAt?: string; };
type PageInfo = { page: number; total: number; totalPages: number };
type Data = {
  beneficiaries: Beneficiary[]; assignmentBeneficiaries: Pick<Beneficiary, "id" | "reference" | "name" | "ageBand">[];
  commitments: Assignment[]; intents: Assignment[]; donations: Assignment[];
  pagination: { pageSize: number; beneficiaries: PageInfo; commitments: PageInfo; intents: PageInfo; donations: PageInfo };
  summary: { unassigned: number };
};
const field = { width: "100%", padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "#fff", font: "inherit" } as const;
const currency = (minor: string, code: string, lang: string) => new Intl.NumberFormat(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency: code }).format(Number(minor) / 100);
const AGE_LABELS: Record<string, string> = { UNDER_5: "< 5 ans", AGE_5_9: "5–9 ans", AGE_10_14: "10–14 ans", AGE_15_17: "15–17 ans" };
const ageLabel = (age: string) => AGE_LABELS[age] ?? age;

export default function SponsorshipsPage() {
  const params = useSearchParams();
  const lang = resolveUiLanguage(params.get("lang"));
  const t = (value: string) => adminFormText(lang, value);
  const [data, setData] = useState<Data>({ beneficiaries: [], assignmentBeneficiaries: [], commitments: [], intents: [], donations: [], pagination: {
    pageSize: 25,
    beneficiaries: { page: 1, total: 0, totalPages: 0 },
    commitments: { page: 1, total: 0, totalPages: 0 },
    intents: { page: 1, total: 0, totalPages: 0 },
    donations: { page: 1, total: 0, totalPages: 0 },
  }, summary: { unassigned: 0 } });
  const [pages, setPages] = useState({ beneficiaries: 1, commitments: 1, intents: 1, donations: 1 });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    const search = new URLSearchParams({
      beneficiariesPage: String(pages.beneficiaries),
      commitmentsPage: String(pages.commitments),
      intentsPage: String(pages.intents),
      donationsPage: String(pages.donations),
      q: query,
    });
    const response = await fetch(`/api/internal/sponsorships?${search.toString()}`, { cache: "no-store" });
    const body = await response.json() as Data & { error?: string };
    if (!response.ok) throw new Error(body.error === "FORBIDDEN" ? t("Accès non autorisé.") : t("Chargement impossible."));
    setData(body);
  }, [lang, pages, query]);

  useEffect(() => { void load().catch(reason => setError(reason instanceof Error ? reason.message : t("Erreur réseau."))); }, [load]);

  async function assign(targetType: "COMMITMENT" | "INTENT" | "DONATION", row: Assignment, beneficiaryId: string) {
    setBusy(row.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/sponsorships", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId: row.id, beneficiaryId: beneficiaryId || null }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? t("Affectation impossible."));
      setMessage(t("Affectation du parrainage mise à jour."));
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("Erreur réseau.")); }
    finally { setBusy(""); }
  }

  const children = data.beneficiaries.filter(item => !query.trim()
    || item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    || item.reference.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const unassigned = data.summary.unassigned;
  const activeChildren = data.pagination.beneficiaries.total;

  function changePage(key: keyof typeof pages, page: number) {
    setPages(current => ({ ...current, [key]: page }));
  }

  function paginationControls(key: keyof typeof pages, label: string) {
    const info = data.pagination[key];
    if (info.totalPages <= 1) return <p style={{ color: "var(--muted)", fontSize: 12 }}> {info.total} {t("élément(s)")}</p>;
    return <nav aria-label={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 2px" }}>
      <span style={{ fontSize: 13, color: "var(--muted)" }}>{t("Page")} {info.page} / {info.totalPages} · {info.total} {t("élément(s)")}</span>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" disabled={info.page <= 1} onClick={() => changePage(key, info.page - 1)} style={field}>{t("Précédent")}</button>
        <button type="button" disabled={info.page >= info.totalPages} onClick={() => changePage(key, info.page + 1)} style={field}>{t("Suivant")}</button>
      </div>
    </nav>;
  }

  function assignmentCard(row: Assignment, targetType: "COMMITMENT" | "INTENT" | "DONATION") {
    const beneficiaryOptions = new Map<string, Pick<Beneficiary, "id" | "reference" | "name" | "ageBand">>();
    for (const item of data.beneficiaries) beneficiaryOptions.set(item.id, item);
    for (const item of data.assignmentBeneficiaries) beneficiaryOptions.set(item.id, item);
    const frequency = row.frequency === "MONTHLY" ? "mensuel" : row.frequency === "QUARTERLY" ? "trimestriel" : row.frequency === "YEARLY" ? "annuel" : "";
    return <article key={row.id} style={{ background: "white", border: "1px solid #e2eae4", borderRadius: 10, padding: 16, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "baseline" }}>
        <strong>{row.name}</strong><strong>{currency(row.amountMinor, row.currency, lang)}</strong>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>{row.reference}</span>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>{row.email ?? "—"} · {row.phone ?? "—"}</p>
      <p style={{ margin: 0, fontSize: 13 }}>{targetType === "COMMITMENT" ? t("Engagement récurrent") + " · " + frequency + " · " + t(row.status) : targetType === "INTENT" ? t("Demande de contribution ponctuelle") + " · " + t(row.status) : t("Don enregistré") + " · " + t(row.status) + " · " + (row.channel ?? "")}</p>
      <label style={{ display: "grid", gap: 5, maxWidth: 620 }}>
        <span>{t("Bénéficiaire associé — visible uniquement par l’équipe autorisée")}</span>
        <select value={row.beneficiary?.id ?? ""} disabled={busy === row.id} onChange={event => void assign(targetType, row, event.target.value)} style={field}>
          <option value="">{t("Non affecté")}</option>
          {[...beneficiaryOptions.values()].map(child => <option key={child.id} value={child.id}>{child.name} · {child.reference} · {ageLabel(child.ageBand)}</option>)}
        </select>
      </label>
    </article>;
  }

  return <main className="soaty-sponsorship-page" style={{ maxWidth: 1180, margin: "0 auto", padding: "20px 20px 48px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
        <h1 style={{ fontSize: 32, margin: "12px 0 4px" }}>{t("Parrainages individuels")}</h1>
        <p style={{ color: "var(--muted)", margin: 0 }}>{t("Associez les demandes et engagements à un enfant déjà enregistré, sans publier son dossier.")}</p>
      </div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={field}>{t("Déconnexion")}</button>
    </header>

    <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginTop: 22 }}>
      <div style={{ background: "white", padding: 16, border: "1px solid #e2eae4", borderRadius: 10 }}><small>{t("Bénéficiaires actifs")}</small><h2 style={{ margin: "5px 0" }}>{activeChildren}</h2></div>
      <div style={{ background: "white", padding: 16, border: "1px solid #e2eae4", borderRadius: 10 }}><small>{t("Demandes à affecter")}</small><h2 style={{ margin: "5px 0" }}>{unassigned}</h2></div>
      <div style={{ background: "white", padding: 16, border: "1px solid #e2eae4", borderRadius: 10 }}><small>{t("Engagements individuels")}</small><h2 style={{ margin: "5px 0" }}>{data.pagination.commitments.total}</h2></div>
      <div style={{ background: "white", padding: 16, border: "1px solid #e2eae4", borderRadius: 10 }}><small>{t("Demandes ponctuelles")}</small><h2 style={{ margin: "5px 0" }}>{data.pagination.intents.total}</h2></div>
    </section>

    {message && <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p>}

    <section style={{ marginTop: 24 }}>
      <h2>{t("Contributions confirmées par bénéficiaire")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Seuls les dons validés sont comptabilisés. Les engagements et demandes en attente ne sont pas des recettes.")}</p>
      <input aria-label={t("Rechercher un bénéficiaire")} placeholder={t("Rechercher par nom ou référence interne")} value={query} onChange={event => { setQuery(event.target.value); setPages(current => ({ ...current, beneficiaries: 1 })); }} style={{ ...field, maxWidth: 520, marginBottom: 12 }}/>
      <div style={{ display: "grid", gap: 8 }}>
        {children.map(child => <article key={child.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 12, alignItems: "center", background: "white", padding: 14, border: "1px solid #e2eae4", borderRadius: 9 }}>
          <div><strong>{child.name}</strong><p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--muted)" }}>{child.reference} · {ageLabel(child.ageBand)} · {child._count?.recurringDonations ?? 0} {t("engagement(s)")}</p></div>
          <div style={{ textAlign: "right", fontSize: 13 }}><strong>{currency(child.giving.HTG, "HTG", lang)}</strong><br/><strong>{currency(child.giving.USD, "USD", lang)}</strong><small style={{ display: "block", color: "var(--muted)" }}>{child.giving.count} {t("don(s) validé(s)")}</small></div>
        </article>)}
        {children.length === 0 && <p>{t("Aucun bénéficiaire actif trouvé.")}</p>}
      </div>
      {paginationControls("beneficiaries", t("Pagination des bénéficiaires"))}
    </section>

    <section style={{ marginTop: 28 }}>
      <h2>{t("Engagements récurrents à affecter")}</h2>
      <div style={{ display: "grid", gap: 10 }}>{data.commitments.map(row => assignmentCard(row, "COMMITMENT"))}
        {data.commitments.length === 0 && <p>{t("Aucun engagement individuel.")}</p>}</div>
      {paginationControls("commitments", t("Pagination des engagements"))}
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>{t("Demandes ponctuelles à affecter")}</h2>
      <div style={{ display: "grid", gap: 10 }}>{data.intents.map(row => assignmentCard(row, "INTENT"))}
        {data.intents.length === 0 && <p>{t("Aucune demande de parrainage ponctuelle.")}</p>}</div>
      {paginationControls("intents", t("Pagination des demandes ponctuelles"))}
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>{t("Dons enregistrés à rattacher au parrainage")}</h2>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>{t("Cette liste inclut les dons non encore associés à un enfant. N’affectez ici que les contributions explicitement destinées au parrainage individuel.")}</p>
      <div style={{ display: "grid", gap: 10 }}>{data.donations.map(row => assignmentCard(row, "DONATION"))}
        {data.donations.length === 0 && <p>{t("Aucun don enregistré à rattacher.")}</p>}</div>
      {paginationControls("donations", t("Pagination des dons"))}
    </section>
    <aside style={{ marginTop: 24, padding: 14, border: "1px solid #d9e5dc", borderRadius: 9, color: "var(--muted)", fontSize: 13 }}>
      {t("Protection de l’enfance : aucun profil individuel n’est affiché au public. Les affectations sont réservées à l’équipe autorisée. Les paiements ne sont confirmés que par le parcours de validation existant. Les engagements récurrents ne déclenchent aucun prélèvement automatique.")}
    </aside>
  </main>;
}
