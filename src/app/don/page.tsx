import Link from "next/link";
import { prisma } from "@/lib/prisma";
import DonationForm from "./donation-form";

export const dynamic = "force-dynamic";

export default async function DonatePage({ searchParams }: { searchParams: Promise<{ campaign?: string; lang?: string }> }) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { status: "PUBLISHED", active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true, title: true, targetCurrency: true },
  });

  return <main className="donation-page">
    <header className="donation-header"><Link href={"/?lang=" + lang}>← SOATY</Link><span>FR · HT · EN</span></header>
    <div className="donation-layout">
      <section className="donation-intro"><p className="donation-eyebrow">SOVE AVNI TIMOUN YO</p><h1>{lang === "en" ? "Give hope. Build a future." : lang === "ht" ? "Bay espwa. Bati yon avni." : "Offrons de l’espoir, construisons l’avenir."}</h1><p>{lang === "en" ? "Every contribution supports children’s education, health and well-being in Haiti." : lang === "ht" ? "Chak kontribisyon soutni edikasyon, sante ak byennèt timoun ann Ayiti." : "Chaque contribution soutient l’éducation, la santé et le bien-être des enfants en Haïti."}</p></section>
      <section className="donation-panel"><h2>{lang === "en" ? "Make a donation" : lang === "ht" ? "Fè yon don" : "Faire un don"}</h2><p>{lang === "en" ? "Complete the form below." : lang === "ht" ? "Ranpli fòm ki anba a." : "Complétez le formulaire ci-dessous."}</p>
        <DonationForm campaigns={campaigns} initialCampaignId={params.campaign} lang={lang} />
        <p className="donation-notice">ⓘ {({ fr: "Les paiements en ligne ne sont pas encore activés. Ce formulaire enregistre une intention de don, pas un paiement.", ht: "Peman sou entènèt poko aktive. Fòm sa a anrejistre yon demann don, se pa yon peman.", en: "Online payments are not enabled yet. This form records a donation pledge, not a payment." })[lang]}</p>
      </section>
    </div>
  </main>;
}
