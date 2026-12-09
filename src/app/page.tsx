import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const campaignPhotos = [
  "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=82"
];

const copy = {
  fr: {
    navMission: "Notre mission", navCampaigns: "Nos campagnes", navTransparency: "Transparence", navDonate: "Soutenir SOATY",
    eyebrow: "Chaque geste ouvre un avenir", title: "L’avenir d’un enfant ne devrait jamais attendre.",
    intro: "SOATY rassemble celles et ceux qui veulent agir concrètement pour les enfants. Découvrez nos actions, choisissez une campagne et suivez les contributions validées.",
    explore: "Découvrir les campagnes", how: "Comment aider ?", trust: "Une solidarité suivie, une gestion responsable.",
    missionEyebrow: "Pourquoi SOATY", missionTitle: "Faire grandir les possibilités, ensemble.",
    missionText: "Nous mobilisons les contributions autour de projets utiles aux enfants. Chaque don enregistré est suivi et chaque campagne rend compte de son objectif.",
    pillar1: "Des projets concrets", pillar1Text: "Des campagnes présentées avec un objectif et une période de collecte.",
    pillar2: "Une gestion responsable", pillar2Text: "Les dons sont enregistrés puis validés par les personnes autorisées.",
    pillar3: "De la transparence", pillar3Text: "Les montants affichés reflètent uniquement les dons validés, dans leur devise d’origine.",
    campaignsEyebrow: "Agir maintenant", campaignsTitle: "Les campagnes à soutenir", campaignsText: "Choisissez une cause et aidez-nous à faire avancer le projet.",
    empty: "Aucune campagne publique n’est ouverte pour le moment. Revenez bientôt pour découvrir nos prochaines actions.",
    collected: "collectés", target: "Objectif", progress: "de l’objectif", view: "Voir la campagne",
    impactTitle: "Un engagement qui se construit avec vous", impactText: "Chaque contribution compte. En soutenant une campagne, vous participez à une action collective suivie avec sérieux.",
    waysTitle: "Comment contribuer ?", way1: "Choisissez une campagne", way1Text: "Parcourez les projets actifs et leurs objectifs.", way2: "Contactez notre équipe", way2Text: "Pour le moment, les paiements en ligne ne sont pas encore activés. Les modalités de contribution sont communiquées par notre équipe.", way3: "Recevez un suivi", way3Text: "Les dons sont enregistrés et validés dans le registre SOATY.",
    contact: "Nous contacter", noPayment: "Paiement en ligne bientôt disponible",
    footer: "Sove Avni Timoun Yo · Ensemble pour l’avenir des enfants.", artTitle: "Un avenir à construire", artCaption: "GRANDIR · APPRENDRE · ESPÉRER", participate: "PARTICIPER", badge: "DONS SUIVIS", privacy: "La protection et la dignité des enfants passent avant toute communication."
  },
  ht: {
    navMission: "Misyon nou", navCampaigns: "Kanpay nou yo", navTransparency: "Transparans", navDonate: "Sipòte SOATY",
    eyebrow: "Chak jès ouvè yon avni", title: "Avni yon timoun pa dwe tann.",
    intro: "SOATY rasanble tout moun ki vle aji toutbon pou timoun yo. Dekouvri aksyon nou yo, chwazi yon kanpay epi swiv kontribisyon ki valide yo.",
    explore: "Dekouvri kanpay yo", how: "Kijan pou ede?", trust: "Solidarite ki byen suiv, jesyon ki responsab.",
    missionEyebrow: "Poukisa SOATY", missionTitle: "Ann grandi posiblite yo ansanm.",
    missionText: "Nou rasanble kontribisyon pou pwojè ki itil timoun yo. Nou suiv chak don ki anrejistre epi chak kanpay montre objektif li.",
    pillar1: "Pwojè konkrè", pillar1Text: "Kanpay ki prezante ak objektif ak peryòd koleksyon.",
    pillar2: "Jesyon responsab", pillar2Text: "Yo anrejistre don yo epi moun ki gen otorizasyon valide yo.",
    pillar3: "Transparans", pillar3Text: "Montan yo montre sèlman don ki valide, nan lajan yo te resevwa a.",
    campaignsEyebrow: "Aji kounye a", campaignsTitle: "Kanpay pou sipòte", campaignsText: "Chwazi yon koz epi ede pwojè a vanse.",
    empty: "Pa gen kanpay piblik ki ouvè pou kounye a. Tounen byento pou dekouvri pwochen aksyon nou yo.",
    collected: "ranmase", target: "Objektif", progress: "nan objektif la", view: "Gade kanpay la",
    impactTitle: "Angajman nou bati ansanm avèk ou", impactText: "Chak kontribisyon konte. Lè ou sipòte yon kanpay, ou patisipe nan yon aksyon kolektif nou suiv avèk serye.",
    waysTitle: "Kijan pou kontribye?", way1: "Chwazi yon kanpay", way1Text: "Gade pwojè ki aktif yo ak objektif yo.", way2: "Kontakte ekip nou an", way2Text: "Pou kounye a, peman sou entènèt poko aktive. Ekip nou an ap ba ou enfòmasyon sou fason pou kontribye.", way3: "Resevwa swivi", way3Text: "Nou anrejistre don yo epi valide yo nan rejis SOATY a.",
    contact: "Kontakte nou", noPayment: "Peman sou entènèt ap disponib byento",
    footer: "Sove Avni Timoun Yo · Ansanm pou avni timoun yo.", artTitle: "Yon avni pou konstwi", artCaption: "GRANDI · APRANN · ESPERE", participate: "PATISIPE", badge: "SWIVI DON YO", privacy: "Pwoteksyon ak diyite timoun yo toujou an premye."
  },
  en: {
    navMission: "Our mission", navCampaigns: "Campaigns", navTransparency: "Transparency", navDonate: "Support SOATY",
    eyebrow: "Every action opens a future", title: "A child’s future should never have to wait.",
    intro: "SOATY brings together people who want to make a practical difference for children. Explore our work, choose a campaign and follow validated contributions.",
    explore: "Explore campaigns", how: "How can I help?", trust: "Thoughtful solidarity. Responsible stewardship.",
    missionEyebrow: "Why SOATY", missionTitle: "Growing possibilities, together.",
    missionText: "We bring contributions together around projects that matter to children. Every recorded donation is tracked, and every campaign shares its goal.",
    pillar1: "Meaningful projects", pillar1Text: "Campaigns with clear goals and collection periods.",
    pillar2: "Responsible stewardship", pillar2Text: "Donations are recorded and validated by authorized team members.",
    pillar3: "Transparency", pillar3Text: "Published totals include validated donations only, in their original currency.",
    campaignsEyebrow: "Make a difference", campaignsTitle: "Campaigns to support", campaignsText: "Choose a cause and help move the project forward.",
    empty: "There are no public campaigns open right now. Please check back soon to see our next initiatives.",
    collected: "raised", target: "Goal", progress: "of goal", view: "View campaign",
    impactTitle: "A commitment built with you", impactText: "Every contribution matters. Supporting a campaign means taking part in a collective effort that is carefully tracked.",
    waysTitle: "How to contribute", way1: "Choose a campaign", way1Text: "Explore active projects and their goals.", way2: "Contact our team", way2Text: "Online payments are not enabled yet. Our team can share the available ways to contribute.", way3: "Stay informed", way3Text: "Donations are recorded and validated in the SOATY register.",
    contact: "Contact our team", noPayment: "Online giving coming soon",
    footer: "Sove Avni Timoun Yo · Together for children’s futures.", artTitle: "A future to build", artCaption: "GROW · LEARN · HOPE", participate: "TAKE PART", badge: "DONATIONS TRACKED", privacy: "Children’s safety and dignity come before publicity."
  }
} as const;

function money(minor: bigint, currency: "HTG" | "USD", lang: string) {
  const locale = lang === "ht" ? "fr-HT" : lang === "en" ? "en-US" : "fr-HT";
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(minor) / 100);
}

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const t = copy[lang];
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: { active: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
    orderBy: { createdAt: "desc" }, take: 6,
    select: { id: true, title: true, description: true, targetMinor: true, targetCurrency: true, endsAt: true }
  });
  const validatedDonationCount = await prisma.donation.count({ where: { status: "VALIDATED" } });
  const totals = campaigns.length ? await prisma.donation.groupBy({
    by: ["campaignId", "currency"], where: { campaignId: { in: campaigns.map(c => c.id) }, status: "VALIDATED" }, _sum: { amountMinor: true }
  }) : [];
  return <main id="top">
    <div className="announcement"><span className="announcement-dot" />{t.trust}</div>
    <header className="site-header wrap">
      <Link href="/" className="brand brand-image" aria-label="SOATY accueil"><span className="brand-logo" aria-hidden="true" /></Link>
      <nav className="main-nav" aria-label="Navigation principale"><a href="#top">{lang === "fr" ? "Accueil" : lang === "ht" ? "Akèy" : "Home"}</a><a href="#mission">{t.navMission}</a><a href="#campagnes">{lang === "fr" ? "Nos actions" : lang === "ht" ? "Aksyon nou yo" : "Our work"}</a><a href="#campagnes">{t.navCampaigns}</a><a href="#realisations">{t.navTransparency}</a><a href="#comment-aider">FAQ</a><a href="#contact">{t.contact}</a></nav>
      <div className="header-actions"><div className="language-switch" aria-label="Choose language"><Link href="/?lang=fr" aria-current={lang === "fr" ? "page" : undefined}>FR</Link><Link href="/?lang=ht" aria-current={lang === "ht" ? "page" : undefined}>HT</Link><Link href="/?lang=en" aria-current={lang === "en" ? "page" : undefined}>EN</Link></div><a className="button button-donate header-cta" href="#comment-aider">{t.navDonate}<span aria-hidden="true">♥</span></a></div>
    </header>

    <section className="hero wrap">
      <div className="hero-copy">
        <p className="eyebrow"><span />{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p className="hero-lede">{t.intro}</p>
        <div className="hero-actions"><a className="button button-primary" href="#campagnes">{t.explore}<span aria-hidden="true">→</span></a><a className="text-link" href="#comment-aider">{t.how} <span aria-hidden="true">↗</span></a></div>
        <div className="hero-note"><span className="note-icon">✳</span><span>{t.privacy}</span></div>
      </div>
      <div className="hero-photo"><img src="https://images.unsplash.com/photo-1548102249-acdce64fffbd?auto=format&fit=crop&fm=jpg&q=85&w=1400" alt="Deux écoliers haïtiens souriants en uniforme" /><div className="hero-photo-caption"><span>✳</span><strong>{t.artTitle}</strong><small>{t.artCaption}</small></div></div>
      <div className="hero-bottom"><span>01 / 03</span><span className="hero-line" /><span>HAÏTI · SOLIDARITÉ · AVENIR</span></div>
    </section>
    <section className="impact-strip wrap" aria-label="Repères SOATY"><article><strong>{campaigns.length}</strong><span>{lang === "fr" ? "Campagnes ouvertes" : lang === "ht" ? "Kanpay ouvè" : "Open campaigns"}</span></article><article><strong>{validatedDonationCount}</strong><span>{lang === "fr" ? "Dons validés" : lang === "ht" ? "Don valide" : "Validated donations"}</span></article><article><strong>HTG · USD</strong><span>{lang === "fr" ? "Deux devises suivies séparément" : lang === "ht" ? "De lajan suiv separeman" : "Two currencies tracked separately"}</span></article><article><strong>FR · HT · EN</strong><span>{lang === "fr" ? "Trois langues" : lang === "ht" ? "Twa lang" : "Three languages"}</span></article></section>

    <section id="mission" className="mission-section">
      <div className="wrap mission-grid"><div><p className="eyebrow">{t.missionEyebrow}</p><h2>{t.missionTitle}</h2></div><div className="mission-copy"><p>{t.missionText}</p><div className="pillars">
        <article><span>01</span><h3>{t.pillar1}</h3><p>{t.pillar1Text}</p></article>
        <article><span>02</span><h3>{t.pillar2}</h3><p>{t.pillar2Text}</p></article>
        <article><span>03</span><h3>{t.pillar3}</h3><p>{t.pillar3Text}</p></article>
      </div></div></div>
    </section>

    <section id="campagnes" className="campaign-section wrap">
      <div className="section-heading"><div><p className="eyebrow">{t.campaignsEyebrow}</p><h2>{t.campaignsTitle}</h2><p>{t.campaignsText}</p></div><span className="section-index">02 — 03</span></div>
      {campaigns.length === 0 ? <div className="empty-state"><span>✳</span><p>{t.empty}</p></div> : <div className="campaign-grid">
        {campaigns.map((c, i) => {
          const collected = totals.filter(x => x.campaignId === c.id && x.currency === c.targetCurrency).reduce((sum, x) => sum + (x._sum.amountMinor ?? 0n), 0n);
          const pct = c.targetMinor > 0n ? Math.min(100, Number(collected * 100n / c.targetMinor)) : 0;
          return <article className="campaign-card" key={c.id}>
            <div className={"campaign-art campaign-art-" + (i % 3)}><img src={campaignPhotos[i % campaignPhotos.length]} alt="" loading="lazy" /><span className="campaign-number">0{i + 1}</span></div>
            <div className="campaign-content"><p className="campaign-kicker">{c.targetCurrency} <span>·</span> {t.target}</p><h3>{c.title}</h3><p className="campaign-description">{c.description}</p>
              <div className="campaign-stats"><strong>{money(collected, c.targetCurrency, lang)}</strong><span>{t.collected}</span></div>
              <div className="progress-track" role="progressbar" aria-label={t.progress} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + "%" }} /></div>
              <div className="progress-meta"><span>{pct}% {t.progress}</span><span>{t.target}: {money(c.targetMinor, c.targetCurrency, lang)}</span></div>
              <Link className="campaign-link" href={"/campagnes/" + c.id + "?lang=" + lang}>{t.view}<span aria-hidden="true">↗</span></Link>
            </div>
          </article>;
        })}
      </div>}
    </section>

    <section id="realisations" className="transparency-section"><div className="wrap transparency-grid"><div className="transparency-symbol">S<span>✳</span></div><div><p className="eyebrow">SOATY · {t.navTransparency}</p><h2>{t.impactTitle}</h2><p>{t.impactText}</p></div><div className="transparency-stamp"><span>✳</span><small>{t.badge}</small></div></div></section>

    <section id="comment-aider" className="ways-section wrap"><div className="section-heading"><div><p className="eyebrow">{t.participate}</p><h2>{t.waysTitle}</h2></div></div><div className="ways-grid">
      <article><span>01</span><h3>{t.way1}</h3><p>{t.way1Text}</p><a href="#campagnes">{t.navCampaigns} ↗</a></article>
      <article className="way-highlight"><span>02</span><h3>{t.way2}</h3><p>{t.way2Text}</p><span className="coming-soon">{t.noPayment}</span></article>
      <article><span>03</span><h3>{t.way3}</h3><p>{t.way3Text}</p></article>
    </div></section>

    <footer id="contact" className="site-footer"><div className="wrap footer-main"><Link href="/" className="brand brand-footer" aria-label="SOATY accueil"><span className="brand-symbol" aria-hidden="true" /><span>SOATY<small>SOVE AVNI TIMOUN YO</small></span></Link><p>{t.footer}</p><a href="#top" aria-label="Retour en haut">↑</a></div><div className="wrap footer-bottom"><span>© {new Date().getFullYear()} SOATY</span><span>{t.privacy}</span><span>HAÏTI</span></div></footer>
  </main>;
}
