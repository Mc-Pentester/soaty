import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const campaignPhotos = [
  "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=85",
  "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=85",
  "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=900&q=85"
];

const copy = {
  fr: {
    home: "Accueil", about: "À propos", actions: "Nos actions", campaigns: "Campagnes", news: "Actualités", faq: "FAQ", contact: "Contact", donate: "Faire un don",
    titleLead: "Ensemble, offrons un meilleur avenir", titleHighlight: "à nos enfants", intro: "SOATY s’engage pour l’éducation, la santé et le bien-être des enfants en Haïti.",
    donateNow: "Faire un don maintenant", discover: "Découvrir SOATY", openCampaigns: "Campagnes ouvertes", validated: "Dons validés", currencies: "Devises suivies séparément", languages: "Langues disponibles",
    campaignsTitle: "Nos Campagnes en Cours", campaignsIntro: "Ensemble, faisons la différence dès aujourd’hui.", raised: "collectés", donations: "dons enregistrés", goal: "Objectif", remaining: "Jours restants", view: "Voir la campagne",
    missionTitle: "Notre mission", missionText: "SOATY œuvre pour une enfance épanouie en Haïti, à travers l’éducation, la santé et la solidarité. Chaque don compte pour bâtir un avenir meilleur.",
    learn: "En savoir plus", education: "Éducation de qualité", health: "Santé et bien-être", solidarity: "Solidarité et inclusion", hope: "Un avenir plein d’espoir",
    how: "Comment contribuer ?", howText: "Choisissez une campagne et contactez notre équipe pour connaître les modalités de contribution. Les paiements en ligne ne sont pas encore activés.",
    contactUs: "Nous contacter", legal: "Mentions légales", privacy: "Politique de confidentialité", terms: "Conditions d’utilisation", empty: "Aucune campagne publique n’est ouverte pour le moment.", emptyFollow: "Revenez bientôt pour découvrir nos prochaines actions.", allRights: "Tous droits réservés.", footer: "Ensemble pour une jeunesse forte et responsable"
  },
  ht: {
    home: "Akèy", about: "Sou nou", actions: "Aksyon nou yo", campaigns: "Kanpay yo", news: "Nouvèl", faq: "FAQ", contact: "Kontak", donate: "Fè yon don",
    titleLead: "Ansanm, ann ofri timoun nou yo", titleHighlight: "yon pi bon avni", intro: "SOATY angaje l pou edikasyon, sante ak byennèt timoun ann Ayiti.",
    donateNow: "Fè yon don kounye a", discover: "Dekouvri SOATY", openCampaigns: "Kanpay ouvè", validated: "Don valide", currencies: "Lajan suiv separeman", languages: "Lang ki disponib",
    campaignsTitle: "Kanpay nou yo an kou", campaignsIntro: "Ansanm, ann fè diferans lan depi jodi a.", raised: "ranmase", donations: "don anrejistre", goal: "Objektif", remaining: "Jou ki rete", view: "Gade kanpay la",
    missionTitle: "Misyon nou", missionText: "SOATY travay pou timoun ann Ayiti grandi byen, atravè edikasyon, sante ak solidarite. Chak don konte pou konstwi yon pi bon avni.",
    learn: "Aprann plis", education: "Bon kalite edikasyon", health: "Sante ak byennèt", solidarity: "Solidarite ak enklizyon", hope: "Yon avni plen espwa",
    how: "Kijan pou kontribye?", howText: "Chwazi yon kanpay epi kontakte ekip nou an pou konnen kijan pou kontribye. Peman sou entènèt poko aktive.",
    contactUs: "Kontakte nou", legal: "Enfòmasyon legal", privacy: "Règleman konfidansyalite", terms: "Kondisyon itilizasyon", empty: "Pa gen kanpay piblik ki ouvè pou kounye a.", emptyFollow: "Retounen byento pou dekouvri pwochen aksyon nou yo.", allRights: "Tout dwa rezève.", footer: "Ansanm pou yon jènès solidè ak responsab"
  },
  en: {
    home: "Home", about: "About", actions: "Our work", campaigns: "Campaigns", news: "News", faq: "FAQ", contact: "Contact", donate: "Donate",
    titleLead: "Together, let’s offer our children", titleHighlight: "a brighter future", intro: "SOATY is committed to education, health and the well-being of children in Haiti.",
    donateNow: "Donate now", discover: "Discover SOATY", openCampaigns: "Open campaigns", validated: "Validated donations", currencies: "Currencies tracked separately", languages: "Available languages",
    campaignsTitle: "Our Current Campaigns", campaignsIntro: "Together, let’s make a difference starting today.", raised: "raised", donations: "recorded donations", goal: "Goal", remaining: "Days remaining", view: "View campaign",
    missionTitle: "Our mission", missionText: "SOATY works for children to thrive in Haiti through education, health and solidarity. Every donation counts toward building a better future.",
    learn: "Learn more", education: "Quality education", health: "Health and well-being", solidarity: "Solidarity and inclusion", hope: "A future full of hope",
    how: "How can you contribute?", howText: "Choose a campaign and contact our team to learn how to contribute. Online payments are not enabled yet.",
    contactUs: "Contact us", legal: "Legal notice", privacy: "Privacy policy", terms: "Terms of use", empty: "There are no public campaigns open right now.", emptyFollow: "Come back soon to discover our next initiatives.", allRights: "All rights reserved.", footer: "Together for a strong and responsible youth"
  }
} as const;

function money(minor: bigint, currency: "HTG" | "USD", lang: string) {
  const locale = lang === "en" ? "en-US" : "fr-HT";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(minor) / 100);
}

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const t = copy[lang];
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
    orderBy: { createdAt: "desc" }, take: 3,
    select: { id: true, title: true, description: true, targetMinor: true, targetCurrency: true, endsAt: true }
  });
  const validatedDonationCount = await prisma.donation.count({ where: { status: "VALIDATED" } });
  const totals = campaigns.length ? await prisma.donation.groupBy({
    by: ["campaignId", "currency"],
    where: { campaignId: { in: campaigns.map(c => c.id) }, status: "VALIDATED" },
    _sum: { amountMinor: true }, _count: { _all: true }
  }) : [];

  return <main className="soaty-home" id="top">
    <header className="soaty-header"><div className="soaty-header-inner">
      <Link href="/" className="soaty-brand" aria-label="SOATY accueil"><img src="/brand/soaty-logo.svg" alt="SOATY — Sove Avni Timoun Yo" /></Link>
      <nav className="soaty-nav" aria-label="Navigation principale">
        <a className="active" href="#top">⌂ {t.home}</a><a href="#mission">{t.about}⌄</a><a href="#mission">{t.actions}⌄</a><a href="#campagnes">{t.campaigns}⌄</a><a href="#mission">{t.news}</a><a href="#contact">{t.faq}</a><a href="#contact">{t.contact}</a>
      </nav>
      <div className="soaty-header-tools"><div className="soaty-languages"><Link href="/?lang=fr" aria-current={lang === "fr" ? "page" : undefined}>FR</Link><Link href="/?lang=ht" aria-current={lang === "ht" ? "page" : undefined}>HT</Link><Link href="/?lang=en" aria-current={lang === "en" ? "page" : undefined}>EN</Link></div><a className="soaty-donate" href="#campagnes">♥ <span>{t.donate}</span></a></div>
    </div></header>

    <section className="soaty-hero soaty-hero--overlay">
      <div className="soaty-hero-backdrop" aria-hidden="true"><img src="/images/soaty-hero.jpg" alt="" /></div>
      <div className="soaty-hero-shade" aria-hidden="true"></div>
      <div className="soaty-hero-copy">
        <h1><span>{t.titleLead}</span><strong>{t.titleHighlight}</strong></h1>
        <p>{t.intro}</p>
        <div className="soaty-hero-actions"><a className="soaty-primary" href="#campagnes">♥ {t.donateNow} <span>→</span></a><a className="soaty-secondary" href="#mission"><span className="play">▶</span>{t.discover}</a></div>
      </div>
      <div className="soaty-wave" aria-hidden="true"></div>
    </section>

    <section className="soaty-impact" aria-label="Indicateurs SOATY">
      <article><span className="impact-icon blue">♟♟</span><div><strong>{campaigns.length}</strong><small>{t.openCampaigns}</small></div></article>
      <article><span className="impact-icon green">▤</span><div><strong>{validatedDonationCount}</strong><small>{t.validated}</small></div></article>
      <article><span className="impact-icon orange">♥</span><div><strong>HTG · USD</strong><small>{t.currencies}</small></div></article>
      <article><span className="impact-icon blue">🤝</span><div><strong>FR · HT · EN</strong><small>{t.languages}</small></div></article>
    </section>

    <section id="campagnes" className="soaty-campaigns"><div className="soaty-section-title"><span></span><div><h2>{t.campaignsTitle}</h2><p>{t.campaignsIntro}</p></div><span></span></div>
      {campaigns.length === 0 ? <div className="soaty-empty"><div className="soaty-empty-illustration" aria-hidden="true"><span>♥</span><i></i><i></i></div><div><strong>{t.empty}</strong><p>{t.emptyFollow}</p></div></div> : <div className="soaty-campaign-grid">{campaigns.map((c, i) => {
        const stat = totals.find(x => x.campaignId === c.id && x.currency === c.targetCurrency);
        const collected = stat?._sum.amountMinor ?? 0n;
        const count = stat?._count._all ?? 0;
        const pct = c.targetMinor > 0n ? Math.min(100, Number(collected * 100n / c.targetMinor)) : 0;
        const days = c.endsAt ? Math.max(0, Math.ceil((c.endsAt.getTime() - now.getTime()) / 86400000)) : null;
        return <article className="soaty-campaign-card" key={c.id}>
          <Link className="soaty-campaign-image" href={"/campagnes/" + c.id + "?lang=" + lang}><img src={campaignPhotos[i]} alt="" loading="lazy" /></Link>
          <div className="soaty-campaign-content"><h3>{c.title}</h3><p>{c.description}</p><div className="soaty-progress"><span style={{ width: pct + "%" }}></span></div>
            <div className="soaty-progress-line"><strong>{pct}%</strong><span>{money(collected, c.targetCurrency, lang)} / {money(c.targetMinor, c.targetCurrency, lang)}</span></div>
            <div className="soaty-campaign-meta"><span>♟ {count} {t.donations}</span>{days !== null && <span>▣ {days} {t.remaining}</span>}</div>
            <Link className="soaty-card-donate" href={"/campagnes/" + c.id + "?lang=" + lang}>{t.view} <span>→</span></Link>
          </div>
        </article>;
      })}</div>}
    </section>

    <section id="mission" className="soaty-mission"><div className="soaty-mission-picture"><img src="https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=700&q=85" alt="Enfants souriants" /></div>
      <div className="soaty-mission-copy"><h2>{t.missionTitle}</h2><p>{t.missionText}</p><a href="#faq">{t.learn} <span>→</span></a></div>
      <div className="soaty-mission-pillars"><div><b className="blue">◆</b>{t.education}</div><div><b className="orange">♥</b>{t.health}</div><div><b className="green">♟</b>{t.solidarity}</div><div><b className="green">❧</b>{t.hope}</div></div>
    </section>

    <footer id="contact" className="soaty-footer"><div className="soaty-footer-main"><Link href="/" aria-label="SOATY accueil"><img src="/brand/soaty-logo.svg" alt="SOATY" /></Link><strong>{t.footer}</strong><div className="soaty-social" aria-label="Réseaux sociaux"><span>f</span><span>▶</span><span>𝕏</span><span>in</span></div><a className="soaty-contact" href="mailto:contact@soaty.org">➤ {t.contactUs}</a></div>
      <div className="soaty-footer-bottom"><span>© {new Date().getFullYear()} SOATY. {t.allRights}</span><span><a href="#contact">{t.legal}</a>　|　<a href="#contact">{t.privacy}</a>　|　<a href="#contact">{t.terms}</a></span><span>🇭🇹 Haïti</span></div>
    </footer>
  </main>;
}
