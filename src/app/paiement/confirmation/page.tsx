import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createDonationReceiptAccessToken } from "@/lib/donation-receipt";
import PublicSocialLinks from "@/app/components/public-social-links";

export const dynamic = "force-dynamic";

export default async function PaymentConfirmationPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { reference } = await searchParams;
  if (!reference || reference.length > 80) notFound();
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { reference },
    select: { status: true, reference: true, donation: { select: { id: true, finalReceiptNumber: true, receiptIssuedAt: true } } },
  });
  if (!attempt) notFound();
  const completed = attempt.status === "COMPLETED";
  const failed = attempt.status === "FAILED";
  let receiptUrl: string | null = null;
  if (completed && attempt.donation?.finalReceiptNumber) {
    try {
      const token = createDonationReceiptAccessToken(attempt.donation.id, attempt.donation.finalReceiptNumber);
      receiptUrl = `/api/public/donations/${encodeURIComponent(attempt.donation.id)}/receipt?token=${encodeURIComponent(token)}`;
    } catch { receiptUrl = null; }
  }
  return <main style={{ maxWidth: 680, margin: "72px auto", padding: "32px 24px", background: "white", border: "1px solid #e2eae4", borderRadius: 16 }}>
    {!completed && !failed && <meta httpEquiv="refresh" content="8" />}
    <p style={{ color: "#176b4b", fontWeight: 800, letterSpacing: 2 }}>SOATY · SOVE AVNI TIMOUN YO</p>
    <h1 style={{ fontSize: 30 }}>{completed ? "Contribution confirmée" : failed ? "Paiement non confirmé" : "Vérification du paiement"}</h1>
    {completed ? <>
      <p>Le prestataire a confirmé le paiement et le don a été inscrit au registre SOATY.</p>
      <p>Référence du paiement : <strong>{attempt.reference}</strong></p>
      <p>Numéro du reçu : <strong>{attempt.donation?.finalReceiptNumber}</strong></p>
      <p>Le reçu confirme l’enregistrement de la contribution par SOATY.</p>
      {receiptUrl ? <p><a href={receiptUrl} style={{ color: "#176b4b", fontWeight: 700 }}>Télécharger mon reçu PDF officiel</a></p> : <p>Le téléchargement du reçu sera disponible dès que le service sécurisé sera configuré.</p>}
    </> : failed ? <>
      <p>Le prestataire indique que cette tentative n’a pas abouti. Aucun don n’a été comptabilisé.</p>
      <p>Référence : <strong>{attempt.reference}</strong></p>
    </> : <>
      <p>Le paiement est encore en cours de confirmation. Ne relancez pas une nouvelle transaction pour le moment.</p>
      <p>Référence : <strong>{attempt.reference}</strong></p>
      <p>Cette page actualise automatiquement le statut toutes les 8 secondes. Le don sera inscrit uniquement après confirmation vérifiée par le serveur.</p>
    </>}
    <Link href={"/paiement/confirmation?reference=" + encodeURIComponent(attempt.reference)} style={{ display: "inline-block", marginTop: 16, color: "#176b4b", fontWeight: 700 }}>Actualiser le statut</Link>
    <p><Link href="/" style={{ color: "#65736b" }}>Retour au portail SOATY</Link></p>
    <PublicSocialLinks />
  </main>;
}
