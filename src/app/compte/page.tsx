import Link from "next/link";
import { redirect } from "next/navigation";
import { DonationStatus } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "./sign-out-button";

function formatAmount(amountMinor: bigint, currency: string) {
  return new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(amountMinor) / 100);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("fr-HT", { dateStyle: "medium" }).format(date);
}

export default async function ComptePage() {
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
          <Link href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 28 }} />
          <p style={{ color: "#176b4b", fontSize: 11, fontWeight: 800, letterSpacing: ".14em", textTransform: "uppercase" }}>Espace donateur</p>
          <h1 style={{ fontSize: 32, color: "#173b59", margin: "8px 0" }}>Bienvenue, {member.name}</h1>
          <p style={{ color: "#65736b", lineHeight: 1.7 }}>Retrouvez ici les dons enregistrés avec votre adresse e-mail vérifiée. Les dons invités restent possibles sans compte.</p>

          <div style={{ marginTop: 24, padding: 18, borderRadius: 9, background: "#f2f6f0" }}>
            <h2 style={{ fontSize: 16, margin: "0 0 8px", color: "#173b59" }}>Mes informations</h2>
            <p style={{ margin: 0, fontSize: 13, color: "#65736b" }}>Nom : {member.name}</p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#65736b" }}>Courriel vérifié : {member.email}</p>
          </div>

          <section style={{ marginTop: 30 }}>
            <h2 style={{ fontSize: 21, color: "#173b59" }}>Mon historique de dons</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, margin: "14px 0 20px" }}>
              {(["HTG", "USD"] as const).map((currency) => (
                <div key={currency} style={{ padding: "12px 16px", background: "#f2f6f0", borderRadius: 8 }}>
                  <p style={{ margin: 0, color: "#65736b", fontSize: 12 }}>Total validé · {currency}</p>
                  <strong style={{ color: "#176b4b", fontSize: 18 }}>{formatAmount(totals[currency] ?? 0n, currency)}</strong>
                </div>
              ))}
            </div>
            {donations.length === 0 ? (
              <p style={{ padding: 18, background: "#f8faf7", borderRadius: 8, color: "#65736b" }}>Aucun don n’est encore associé à cette adresse e-mail. Si vous avez fait un don avec une autre adresse, contactez l’équipe SOATY.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead><tr style={{ textAlign: "left", color: "#65736b", borderBottom: "1px solid #e2e8e1" }}>
                    <th style={{ padding: 10 }}>Date</th><th style={{ padding: 10 }}>Campagne</th><th style={{ padding: 10 }}>Montant</th><th style={{ padding: 10 }}>Statut</th><th style={{ padding: 10 }}>Reçu</th>
                  </tr></thead>
                  <tbody>{donations.map((donation) => (
                    <tr key={donation.id} style={{ borderBottom: "1px solid #edf1ec" }}>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>{formatDate(donation.createdAt)}</td>
                      <td style={{ padding: 10 }}>{donation.campaign?.title ?? "Fonds général"}</td>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>{formatAmount(donation.amountMinor, donation.currency)}</td>
                      <td style={{ padding: 10 }}>{donation.status === DonationStatus.VALIDATED ? "Validé" : donation.status === DonationStatus.PENDING ? "En attente" : "Annulé"}</td>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                        {donation.status === DonationStatus.VALIDATED && donation.finalReceiptNumber && donation.receiptIssuedAt
                          ? <a href={`/api/member/donations/${donation.id}/receipt`} style={{ color: "#176b4b", fontWeight: 700 }}>Télécharger PDF</a>
                          : <span style={{ color: "#89958d" }}>Non disponible</span>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            {donations.length === 100 ? <p style={{ color: "#65736b", fontSize: 12 }}>Les 100 dons les plus récents sont affichés.</p> : null}
          </section>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 28 }}>
            <Link href="/" style={{ display: "inline-block", padding: "12px 16px", borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700, textDecoration: "none" }}>Découvrir les campagnes</Link>
            <SignOutButton />
          </div>
        </section>
      </main>
    );
  } catch (error) {
    if (error instanceof AuthorizationError && error.message === "UNAUTHENTICATED") redirect("/connexion");
    redirect("/");
  }
}
