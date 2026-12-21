import Link from "next/link";
import { redirect } from "next/navigation";
import { DonationStatus } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "./sign-out-button";
import { getSignOutLabel, resolveUiLanguage, type UiLanguage } from "@/lib/ui-language";

const locales: Record<UiLanguage, string> = { fr: "fr-HT", ht: "ht-HT", en: "en-US" };
const languageNames: Record<UiLanguage, string> = { fr: "FR", ht: "Kreyòl", en: "EN" };

const copy = {
  fr: {
    eyebrow: "Espace donateur", welcome: "Bienvenue", intro: "Retrouvez ici les dons enregistrés avec votre adresse e-mail vérifiée. Les dons invités restent possibles sans compte.",
    language: "Langue de l’interface", info: "Mes informations", name: "Nom", verifiedEmail: "Courriel vérifié",
    history: "Mon historique de dons", total: "Total validé", date: "Date", campaign: "Campagne", amount: "Montant",
    status: "Statut", receipt: "Reçu", validated: "Validé", pending: "En attente", cancelled: "Annulé",
    download: "Télécharger PDF", unavailable: "Non disponible", empty: "Aucun don n’est encore associé à cette adresse e-mail. Si vous avez fait un don avec une autre adresse, contactez l’équipe SOATY.",
    latest: "Les 100 dons les plus récents sont affichés.", campaigns: "Découvrir les campagnes", general: "Fonds général",
    signOut: "Déconnexion",
  },
  ht: {
    eyebrow: "Espas donatè", welcome: "Byenveni", intro: "W ap jwenn isit la don ki anrejistre ak adrès imèl ou konfime a. Ou ka fè don san kont tou.",
    language: "Lang koòdone a", info: "Enfòmasyon mwen", name: "Non", verifiedEmail: "Imèl konfime",
    history: "Istwa don mwen yo", total: "Total valide", date: "Dat", campaign: "Kanpay", amount: "Montan",
    status: "Estati", receipt: "Resi", validated: "Valide", pending: "An atant", cancelled: "Anile",
    download: "Telechaje PDF", unavailable: "Pa disponib", empty: "Pa gen don ki asosye ak adrès imèl sa a ankò. Si ou te fè yon don ak yon lòt adrès, kontakte ekip SOATY a.",
    latest: "Se 100 dènye don yo ki parèt.", campaigns: "Dekouvri kanpay yo", general: "Fon jeneral",
    signOut: "Dekonekte",
  },
  en: {
    eyebrow: "Donor area", welcome: "Welcome", intro: "Find donations recorded with your verified email address here. Guest donations are also possible without an account.",
    language: "Interface language", info: "My information", name: "Name", verifiedEmail: "Verified email",
    history: "My donation history", total: "Validated total", date: "Date", campaign: "Campaign", amount: "Amount",
    status: "Status", receipt: "Receipt", validated: "Validated", pending: "Pending", cancelled: "Cancelled",
    download: "Download PDF", unavailable: "Unavailable", empty: "No donations are associated with this email address yet. If you donated using another address, contact the SOATY team.",
    latest: "The 100 most recent donations are shown.", campaigns: "Explore campaigns", general: "General fund",
    signOut: "Sign out",
  },
} satisfies Record<UiLanguage, Record<string, string>>;

function formatAmount(amountMinor: bigint, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(amountMinor) / 100);
}

function formatDate(date: Date, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}

export default async function ComptePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const params = await searchParams;
  const lang = resolveUiLanguage(params.lang);
  const t = copy[lang];
  const locale = locales[lang];

  try {
    const member = await requireRole(["MEMBER"]);
    // A verified mailbox is the ownership proof for donations recorded with that email.
    // Never use a client-supplied donor ID or expose another donor's records.
    const ownerFilter = { donor: { is: { email: { equals: member.email, mode: "insensitive" as const } } } };
    const [donations, validatedTotals] = await Promise.all([
      prisma.donation.findMany({
        where: ownerFilter,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: 100,
        select: {
          id: true, amountMinor: true, currency: true, status: true, createdAt: true,
          finalReceiptNumber: true, receiptIssuedAt: true,
          campaign: { select: { title: true } },
        },
      }),
      prisma.donation.groupBy({
        by: ["currency"],
        where: { ...ownerFilter, status: DonationStatus.VALIDATED },
        _sum: { amountMinor: true },
      }),
    ]);
    const totals = Object.fromEntries(validatedTotals.map((row) => [row.currency, row._sum.amountMinor ?? 0n])) as Record<string, bigint>;

    return (
      <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "8vh 20px" }}>
        <section style={{ maxWidth: 900, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 30 }}>
          <Link href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 20 }} />
          <nav aria-label={t.language} style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 20 }}>
            {(Object.keys(languageNames) as UiLanguage[]).map((code) => (
              <Link key={code} href={`/compte?lang=${code}`} aria-current={lang === code ? "page" : undefined}
                style={{ display: "inline-flex", alignItems: "center", minHeight: 36, padding: "7px 11px", border: lang === code ? "2px solid #1764a4" : "1px solid #cbd9e6", borderRadius: 8, background: lang === code ? "#eaf3fb" : "#fff", color: "#145b96", fontWeight: 800, textDecoration: "none" }}>
                {languageNames[code]}
              </Link>
            ))}
          </nav>
          <p style={{ color: "#176b4b", fontSize: 11, fontWeight: 800, letterSpacing: ".14em", textTransform: "uppercase" }}>{t.eyebrow}</p>
          <h1 style={{ fontSize: 32, color: "#173b59", margin: "8px 0" }}>{t.welcome}, {member.name}</h1>
          <p style={{ color: "#65736b", lineHeight: 1.7 }}>{t.intro}</p>

          <div style={{ marginTop: 24, padding: 18, borderRadius: 9, background: "#f2f6f0" }}>
            <h2 style={{ fontSize: 16, margin: "0 0 8px", color: "#173b59" }}>{t.info}</h2>
            <p style={{ margin: 0, fontSize: 13, color: "#65736b" }}>{t.name} : {member.name}</p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#65736b" }}>{t.verifiedEmail} : {member.email}</p>
          </div>

          <section style={{ marginTop: 30 }}>
            <h2 style={{ fontSize: 21, color: "#173b59" }}>{t.history}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "14px 0 20px" }}>
              {(["HTG", "USD"] as const).map((currency) => (
                <div key={currency} style={{ padding: "12px 16px", background: "#f2f6f0", borderRadius: 8 }}>
                  <p style={{ margin: 0, color: "#65736b", fontSize: 12 }}>{t.total} · {currency}</p>
                  <strong style={{ color: "#176b4b", fontSize: 18 }}>{formatAmount(totals[currency] ?? 0n, currency, locale)}</strong>
                </div>
              ))}
            </div>
            {donations.length === 0 ? (
              <p style={{ padding: 18, background: "#f8faf7", borderRadius: 8, color: "#65736b" }}>{t.empty}</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr style={{ textAlign: "left", color: "#65736b", borderBottom: "1px solid #e2e8e1" }}>
                    <th scope="col" style={{ padding: 10 }}>{t.date}</th><th scope="col" style={{ padding: 10 }}>{t.campaign}</th><th scope="col" style={{ padding: 10 }}>{t.amount}</th><th scope="col" style={{ padding: 10 }}>{t.status}</th><th scope="col" style={{ padding: 10 }}>{t.receipt}</th>
                  </tr></thead>
                  <tbody>{donations.map((donation) => (
                    <tr key={donation.id} style={{ borderBottom: "1px solid #edf1ec" }}>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>{formatDate(donation.createdAt, locale)}</td>
                      <td style={{ padding: 10 }}>{donation.campaign?.title ?? t.general}</td>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>{formatAmount(donation.amountMinor, donation.currency, locale)}</td>
                      <td style={{ padding: 10 }}>{donation.status === DonationStatus.VALIDATED ? t.validated : donation.status === DonationStatus.PENDING ? t.pending : t.cancelled}</td>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                        {donation.status === DonationStatus.VALIDATED && donation.finalReceiptNumber && donation.receiptIssuedAt
                          ? <a href={`/api/member/donations/${donation.id}/receipt`} style={{ color: "#176b4b", fontWeight: 700 }}>{t.download}</a>
                          : <span style={{ color: "#89958d" }}>{t.unavailable}</span>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {donations.length === 100 ? <p style={{ color: "#65736b", fontSize: 12 }}>{t.latest}</p> : null}
          </section>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 28 }}>
            <Link href="/" style={{ display: "inline-block", padding: "12px 16px", borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700, textDecoration: "none" }}>{t.campaigns}</Link>
            <Link href="/changer-mot-de-passe" style={{ display: "inline-block", padding: "12px 16px", borderRadius: 7, border: "1px solid #176b4b", color: "#176b4b", fontWeight: 700, textDecoration: "none" }}>Changer mon mot de passe</Link>\n            <SignOutButton label={getSignOutLabel(lang)} />
          </div>
        </section>
      </main>
    );
  } catch (error) {
    if (error instanceof AuthorizationError && error.message === "UNAUTHENTICATED") redirect("/connexion");
    redirect("/");
  }
}
