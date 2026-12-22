import Link from "next/link";
import { prisma } from "@/lib/prisma";
import RecurringDonationForm from "./recurring-donation-form";
import PublicSocialLinks from "@/app/components/public-social-links";

export const dynamic = "force-dynamic";

export default async function RecurringDonationsPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  const language = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { status: "PUBLISHED", active: true, AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
    ] },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
    select: { id: true, title: true, targetCurrency: true },
  });

  const content = {
    fr: { back: "← Faire un don ponctuel", eyebrow: "SOUTIEN DURABLE", title: "Un soutien régulier, un avenir plus solide.", intro: "Choisissez un montant et une fréquence pour soutenir durablement SOATY, parrainer un programme ou contribuer au parrainage individuel d’un enfant déjà inscrit.", note: "Votre engagement est une intention récurrente, pas une autorisation de prélèvement. Chaque versement sera organisé et confirmé séparément." },
    ht: { back: "← Fè yon don yon sèl fwa", eyebrow: "SIPÒ KI DIRE", title: "Yon sipò regilye pou yon avni ki pi solid.", intro: "Chwazi yon montan ak yon frekans pou soutni misyon SOATY, fè parennaj yon pwogram oswa kontribye nan parennaj yon timoun ki deja nan rejis la.", note: "Angajman ou an se yon demann pou kontribye regilyèman, se pa yon otorizasyon pou retire lajan otomatikman. Chak kontribisyon ap òganize epi konfime apa." },
    en: { back: "← Make a one-time donation", eyebrow: "SUSTAINED SUPPORT", title: "Regular support. A stronger future.", intro: "Choose an amount and frequency to sustain SOATY's mission, sponsor a program, or support an already registered child.", note: "This is a recurring pledge, not authorization for automatic charges. Each contribution will be arranged and confirmed separately." }
  } as const;
  const t = content[language];

  return <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
      <Link href={"/?lang=" + language} style={{ color: "#176b4b", fontWeight: 800, textDecoration: "none" }}>SOATY</Link>
      <nav aria-label="Language"><Link href="/don/recurrents?lang=fr">FR</Link> · <Link href="/don/recurrents?lang=ht">HT</Link> · <Link href="/don/recurrents?lang=en">EN</Link></nav>
    </header>
    <section style={{ margin: "36px 0 24px" }}>
      <Link href={"/don?lang=" + language} style={{ color: "#65736b", textDecoration: "none" }}>{t.back}</Link>
      <p style={{ color: "#176b4b", fontWeight: 800, letterSpacing: 1.5, fontSize: 12 }}>{t.eyebrow}</p>
      <h1 style={{ color: "#173b59", fontSize: 36, lineHeight: 1.15 }}>{t.title}</h1>
      <p style={{ color: "#52645a", lineHeight: 1.7 }}>{t.intro}</p>
      <p style={{ background: "#f1f6f1", padding: 14, borderRadius: 8, color: "#52645a", lineHeight: 1.6 }}>{t.note}</p>
    </section>
    <RecurringDonationForm campaigns={campaigns} language={language}/>
    <PublicSocialLinks />
  </main>;
}
