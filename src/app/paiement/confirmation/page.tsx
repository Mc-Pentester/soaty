import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PaymentConfirmationPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { reference } = await searchParams;
  if (!reference || reference.length > 80) notFound();
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { reference },
    select: { status: true, reference: true, donation: { select: { finalReceiptNumber: true, receiptIssuedAt: true } } },
  });
  if (!attempt) notFound();
  const completed = attempt.status === "COMPLETED";
  const failed = attempt.status === "FAILED";
  return <main style={{ maxWidth: 680, margin: "72px auto", padding: "32px 24px", background: "white", border: "1px solid #e2eae4", borderRadius: 16 }}>
    <p style={{ color: "#176b4b", fontWeight: 800, letterSpacing: 2 }}>SOATY · SOVE AVNI TIMOUN YO</p>
    <h1 style={{ fontSize: 30 }}>{completed ? "Contribution confirmée" : failed ? "Paiement non confirmé" : "Vérification du paiement"}</h1>
    {completed ? <>
      <p>Le prestataire a confirmé le paiement et le don a été inscrit au registre SOATY.</p>
      <p>Référence du paiement : <strong>{attempt.reference}</strong></p>
      <p>Numéro du reçu : <strong>{attempt.donation?.finalReceiptNumber}</strong></p>
      <p>Le reçu confirme l’enregistrement de la contribution par SOATY.</p>
    </> : failed ? <>
      <p>Le prestataire indique que cette tentative n’a pas abouti. Aucun don n’a été comptabilisé.</p>
      <p>Référence : <strong>{attempt.reference}</strong></p>
    </> : <>
      <p>Le paiement est encore en cours de confirmation. Ne relancez pas une nouvelle transaction pour le moment.</p>
      <p>Référence : <strong>{attempt.reference}</strong></p>
      <p>Actualisez cette page dans quelques instants. Le registre sera mis à jour uniquement après confirmation vérifiée par le serveur.</p>
    </>}
    <Link href={"/paiement/confirmation?reference=" + encodeURIComponent(attempt.reference)} style={{ display: "inline-block", marginTop: 16, color: "#176b4b", fontWeight: 700 }}>Actualiser le statut</Link>
    <p><Link href="/" style={{ color: "#65736b" }}>Retour au portail SOATY</Link></p>
  </main>;
}
