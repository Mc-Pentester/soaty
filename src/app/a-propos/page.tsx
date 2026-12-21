import type { Metadata } from "next";
import Link from "next/link";
import PublicNavigation from "@/app/components/public-navigation";

export const metadata: Metadata = {
  title: "À propos — SOATY | Sove Avni Timoun Yo",
  description: "Découvrez la mission, les engagements et les possibilités de partenariat avec SOATY.",
};

const content = {
  fr: {
    home: "Accueil", about: "À propos", actions: "Nos actions", campaigns: "Campagnes", faq: "FAQ", contact: "Contact", donate: "Faire un don", menu: "Menu", close: "Fermer", language: "Langue",
    eyebrow: "Qui sommes-nous ?", title: "SOATY — Sove Avni Timoun Yo", subtitle: "Ensemble, investissons dans l’avenir des enfants.", introTitle: "Une organisation engagée pour les enfants", intro: "SOATY (Sove Avni Timoun Yo), également connu sous l’appellation Swatsi, est une organisation engagée dans une démarche de solidarité et d’accompagnement des enfants. Nous croyons que chaque enfant mérite des possibilités réelles de grandir, d’apprendre et de construire son avenir dans un environnement favorable à son développement.",
    missionTitle: "Notre mission", mission: "Mobiliser des ressources humaines, matérielles et financières afin de soutenir les enfants qui ont besoin d’un accompagnement et de possibilités supplémentaires pour progresser. Nous voulons construire un réseau de solidarité dans lequel les donateurs et les partenaires contribuent concrètement à améliorer les perspectives d’avenir des enfants.",
    areasTitle: "Nos domaines d’intervention", areasIntro: "Une approche centrée sur les besoins essentiels et le potentiel de chaque enfant.", education: "Éducation", educationText: "Contribuer à améliorer l’accès à l’apprentissage et à l’accompagnement scolaire.", wellbeing: "Bien-être", wellbeingText: "Soutenir les initiatives qui favorisent le développement et les conditions de vie des enfants.", solidarity: "Solidarité", solidarityText: "Mobiliser des personnes et des organisations autour des besoins des enfants.", sponsorship: "Parrainage", sponsorshipText: "Permettre aux donateurs de soutenir un bénéficiaire ou de contribuer à un programme collectif.",
    sponsorTitle: "Le programme de parrainage", sponsorIntro: "Une manière concrète de créer une solidarité durable autour des enfants bénéficiaires.", individual: "Parrainage individuel", individualText: "Un donateur peut soutenir un bénéficiaire à travers une contribution ponctuelle ou un engagement de soutien.", collective: "Parrainage collectif", collectiveText: "Plusieurs donateurs peuvent unir leurs contributions afin de soutenir les besoins d’un même bénéficiaire ou de participer à un programme collectif.", privacy: "La gestion du parrainage protège strictement l’identité, la vie privée et les informations personnelles des enfants.",
    whyTitle: "Pourquoi soutenir SOATY ?", whyIntro: "Votre soutien peut contribuer à renforcer les possibilités offertes aux enfants, soutenir les initiatives éducatives et sociales, développer les activités d’accompagnement et étendre les programmes de solidarité.",
    trustTitle: "Transparence et responsabilité", trustIntro: "La confiance des donateurs est essentielle. SOATY accorde une importance particulière à une gestion rigoureuse et responsable des contributions.", trust1: "Enregistrement et suivi des contributions.", trust2: "Distinction entre les engagements de don et les sommes effectivement reçues.", trust3: "Suivi des fonds selon leur destination et traçabilité des opérations.", trust4: "Rapports destinés à rendre compte de l’utilisation des ressources.", trust5: "Protection des données personnelles des enfants et de leurs familles.", trustNote: "Une contribution n’est considérée comme reçue qu’après confirmation effective du paiement.",
    partnerTitle: "Devenir partenaire", partnerIntro: "Plusieurs formes de collaboration sont possibles :", partner1: "Don financier", partner1Text: "Contribution ponctuelle ou soutien régulier volontaire.", partner2: "Parrainage", partner2Text: "Soutien individuel ou collectif des bénéficiaires.", partner3: "Don matériel", partner3Text: "Fournitures, équipements et ressources utiles aux activités.", partner4: "Partenariat institutionnel", partner4Text: "Collaboration avec des entreprises, associations et fondations.", partner5: "Accompagnement technique", partner5Text: "Mise à disposition de compétences, de services ou d’expertise.",
    visionTitle: "Notre vision", vision: "Contribuer à bâtir un environnement dans lequel les enfants disposent de meilleures possibilités pour apprendre, grandir et préparer leur avenir. Nous sommes convaincus que la solidarité peut devenir un véritable levier de changement lorsqu’elle est organisée, transparente et orientée vers des objectifs concrets.",
    callTitle: "Ensemble, donnons davantage de possibilités à la prochaine génération.", callText: "Nous invitons les particuliers, les entreprises, les fondations et les partenaires de bonne volonté à rejoindre cette démarche.", contactUs: "Contacter SOATY", instagram: "Instagram", instagramCta: "Suivre SOATY sur Instagram", allRights: "Tous droits réservés.", footer: "Ensemble pour l’avenir des enfants"
  },
  ht: {
    home: "Akèy", about: "Sou nou", actions: "Aksyon nou yo", campaigns: "Kanpay yo", faq: "FAQ", contact: "Kontak", donate: "Fè yon don", menu: "Meni", close: "Fèmen", language: "Lang",
    eyebrow: "Ki moun nou ye?", title: "SOATY — Sove Avni Timoun Yo", subtitle: "Ansanm, ann envesti nan avni timoun yo.", introTitle: "Yon òganizasyon ki angaje pou timoun yo", intro: "SOATY (Sove Avni Timoun Yo), yo konnen tou sou non Swatsi, se yon òganizasyon ki angaje nan solidarite ak akonpayman timoun yo. Nou kwè chak timoun merite bon opòtinite pou grandi, aprann epi prepare avni li.",
    missionTitle: "Misyon nou", mission: "Mobilize resous imen, materyèl ak finansye pou soutni timoun ki bezwen akonpayman ak plis opòtinite pou avanse. Nou vle konstwi yon rezo solidarite kote donatè ak patnè yo kontribye pou amelyore avni timoun yo.",
    areasTitle: "Domèn entèvansyon nou yo", areasIntro: "Yon apwòch ki konsantre sou bezwen fondamantal ak kapasite chak timoun.", education: "Edikasyon", educationText: "Amelyore aksè ak aprantisaj ak akonpayman lekòl.", wellbeing: "Byennèt", wellbeingText: "Soutni inisyativ ki favorize devlopman ak kondisyon lavi timoun yo.", solidarity: "Solidarite", solidarityText: "Mobilize moun ak òganizasyon pou reponn ak bezwen timoun yo.", sponsorship: "Parennaj", sponsorshipText: "Pèmèt donatè yo soutni yon benefisyè oswa yon pwogram kolektif.",
    sponsorTitle: "Pwogram parennaj la", sponsorIntro: "Yon fason konkrè pou konstwi solidarite dirab bò kote timoun benefisyè yo.", individual: "Parennaj endividyèl", individualText: "Yon donatè kapab soutni yon benefisyè ak yon kontribisyon yon sèl fwa oswa yon angajman.", collective: "Parennaj kolektif", collectiveText: "Plizyè donatè kapab mete kontribisyon yo ansanm pou soutni bezwen yon benefisyè oswa yon pwogram kolektif.", privacy: "Jesyon parennaj la pwoteje idantite, vi prive ak enfòmasyon pèsonèl timoun yo.",
    whyTitle: "Poukisa pou soutni SOATY?", whyIntro: "Sipò nou kapab ogmante opòtinite timoun yo, soutni inisyativ edikatif ak sosyal, devlope aktivite akonpayman epi elaji pwogram solidarite yo.",
    trustTitle: "Transparans ak responsabilite", trustIntro: "Konfyans donatè yo enpòtan anpil. SOATY bay anpil enpòtans ak jesyon serye ak responsab kontribisyon yo.", trust1: "Anrejistre epi suiv kontribisyon yo.", trust2: "Separe angajman don ak lajan ki vrèman resevwa.", trust3: "Suiv lajan yo selon objektif yo epi kenbe tras operasyon yo.", trust4: "Prepare rapò sou itilizasyon resous yo.", trust5: "Pwoteje enfòmasyon pèsonèl timoun yo ak fanmi yo.", trustNote: "Nou konsidere yon kontribisyon kòm resevwa sèlman apre peman an konfime.",
    partnerTitle: "Vin patnè", partnerIntro: "Gen plizyè fason pou kolabore :", partner1: "Don finansye", partner1Text: "Kontribisyon yon sèl fwa oswa sipò regilye volontè.", partner2: "Parennaj", partner2Text: "Sipò endividyèl oswa kolektif pou benefisyè yo.", partner3: "Don materyèl", partner3Text: "Founiti, ekipman ak resous ki itil pou aktivite yo.", partner4: "Patenarya enstitisyonèl", partner4Text: "Kolaborasyon ak antrepriz, asosyasyon ak fondasyon.", partner5: "Sipò teknik", partner5Text: "Pataje konpetans, sèvis oswa ekspètiz.",
    visionTitle: "Vizyon nou", vision: "Kontribye pou konstwi yon anviwònman kote timoun yo jwenn plis opòtinite pou aprann, grandi epi prepare avni yo. Nou kwè solidarite kapab pote chanjman lè li byen òganize, transparan epi baze sou objektif konkrè.",
    callTitle: "Ansanm, ann bay pwochen jenerasyon an plis opòtinite.", callText: "Nou envite moun, antrepriz, fondasyon ak patnè ki vle ede pou yo patisipe nan demach sa a.", contactUs: "Kontakte SOATY", instagram: "Instagram", instagramCta: "Swiv SOATY sou Instagram", allRights: "Tout dwa rezève.", footer: "Ansanm pou avni timoun yo"
  },
  en: {
    home: "Home", about: "About", actions: "Our work", campaigns: "Campaigns", faq: "FAQ", contact: "Contact", donate: "Donate", menu: "Menu", close: "Close", language: "Language",
    eyebrow: "Who we are", title: "SOATY — Sove Avni Timoun Yo", subtitle: "Together, let’s invest in children’s futures.", introTitle: "An organization committed to children", intro: "SOATY (Sove Avni Timoun Yo), also known as Swatsi, is an organization committed to solidarity and supporting children. We believe every child deserves meaningful opportunities to grow, learn and build a future in an environment that supports their development.",
    missionTitle: "Our mission", mission: "To mobilize human, material and financial resources to support children who need guidance and additional opportunities to thrive. We aim to build a solidarity network where donors and partners can make a practical contribution to improving children’s future prospects.",
    areasTitle: "Our areas of work", areasIntro: "An approach focused on children’s essential needs and potential.", education: "Education", educationText: "Help improve access to learning and educational support.", wellbeing: "Well-being", wellbeingText: "Support initiatives that promote children’s development and living conditions.", solidarity: "Solidarity", solidarityText: "Bring people and organizations together around children’s needs.", sponsorship: "Sponsorship", sponsorshipText: "Enable donors to support a beneficiary or contribute to a collective program.",
    sponsorTitle: "The sponsorship program", sponsorIntro: "A practical way to build lasting solidarity around children who benefit from support.", individual: "Individual sponsorship", individualText: "A donor may support a beneficiary through a one-time contribution or a voluntary commitment.", collective: "Collective sponsorship", collectiveText: "Several donors can combine contributions to support one beneficiary’s needs or take part in a collective program.", privacy: "Sponsorship is managed with strict protection of children’s identities, privacy and personal information.",
    whyTitle: "Why support SOATY?", whyIntro: "Your support can help expand opportunities for children, strengthen educational and social initiatives, develop support activities and extend solidarity programs.",
    trustTitle: "Transparency and accountability", trustIntro: "Donor trust is essential. SOATY is committed to rigorous and responsible contribution management.", trust1: "Record and track contributions.", trust2: "Distinguish donation commitments from funds actually received.", trust3: "Track funds according to their purpose and maintain transaction traceability.", trust4: "Prepare reports on how resources are used.", trust5: "Protect children’s and families’ personal information.", trustNote: "A contribution is considered received only after payment has been confirmed.",
    partnerTitle: "Become a partner", partnerIntro: "There are several ways to collaborate:", partner1: "Financial donation", partner1Text: "A one-time contribution or voluntary ongoing support.", partner2: "Sponsorship", partner2Text: "Individual or collective support for beneficiaries.", partner3: "Material donation", partner3Text: "Supplies, equipment and resources useful to our activities.", partner4: "Institutional partnership", partner4Text: "Collaboration with businesses, associations and foundations.", partner5: "Technical support", partner5Text: "Sharing skills, services or expertise.",
    visionTitle: "Our vision", vision: "To help build an environment where children have better opportunities to learn, grow and prepare for their future. We believe solidarity can be a real force for change when it is organized, transparent and focused on concrete goals.",
    callTitle: "Together, let’s create more opportunities for the next generation.", callText: "We invite individuals, businesses, foundations and partners to join this effort.", contactUs: "Contact SOATY", instagram: "Instagram", instagramCta: "Follow SOATY on Instagram", allRights: "All rights reserved.", footer: "Together for children’s futures"
  }
} as const;

export default async function AboutPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const t = content[lang];

  return <main className="soaty-about-page">
    <header className="soaty-header"><div className="soaty-header-inner">
      <Link href={"/?lang=" + lang} className="soaty-brand" aria-label="SOATY accueil"><img src="/brand/soaty-logo.svg" alt="SOATY — Sove Avni Timoun Yo" /></Link>
      <PublicNavigation lang={lang} labels={{ home: t.home, about: t.about, actions: t.actions, campaigns: t.campaigns, faq: t.faq, contact: t.contact, menu: t.menu, close: t.close, language: t.language }} />
      <div className="soaty-header-tools"><div className="soaty-languages"><Link href="/a-propos?lang=fr" aria-current={lang === "fr" ? "page" : undefined}>FR</Link><Link href="/a-propos?lang=ht" aria-current={lang === "ht" ? "page" : undefined}>HT</Link><Link href="/a-propos?lang=en" aria-current={lang === "en" ? "page" : undefined}>EN</Link></div><Link className="soaty-donate" href={"/don?lang=" + lang}>♥ <span>{t.donate}</span></Link></div>
    </div></header>

    <section className="about-hero">
      <div className="about-container"><span className="about-eyebrow">{t.eyebrow}</span><h1>{t.title}</h1><p className="about-subtitle">{t.subtitle}</p></div>
    </section>

    <div className="about-container about-content">
      <section className="about-intro about-panel"><div className="about-mark" aria-hidden="true">S</div><div><span className="about-kicker">SOATY</span><h2>{t.introTitle}</h2><p>{t.intro}</p></div></section>

      <section className="about-mission about-panel"><div><span className="about-kicker">01</span><h2>{t.missionTitle}</h2><p>{t.mission}</p></div><div className="about-mission-art" aria-hidden="true"><span>♥</span><small>SOATY</small></div></section>

      <section className="about-areas"><div className="about-section-heading"><span className="about-kicker">02</span><h2>{t.areasTitle}</h2><p>{t.areasIntro}</p></div><div className="about-card-grid">
        <article className="about-card"><span className="about-card-icon">✦</span><h3>{t.education}</h3><p>{t.educationText}</p></article>
        <article className="about-card"><span className="about-card-icon">♡</span><h3>{t.wellbeing}</h3><p>{t.wellbeingText}</p></article>
        <article className="about-card"><span className="about-card-icon">♧</span><h3>{t.solidarity}</h3><p>{t.solidarityText}</p></article>
        <article className="about-card"><span className="about-card-icon">🤝</span><h3>{t.sponsorship}</h3><p>{t.sponsorshipText}</p></article>
      </div></section>

      <section className="about-sponsorship about-panel"><div className="about-section-heading"><span className="about-kicker">03</span><h2>{t.sponsorTitle}</h2><p>{t.sponsorIntro}</p></div><div className="about-two-columns"><article><h3>{t.individual}</h3><p>{t.individualText}</p></article><article><h3>{t.collective}</h3><p>{t.collectiveText}</p></article></div><p className="about-privacy">🔒 {t.privacy}</p></section>

      <section className="about-why"><span className="about-kicker">04</span><h2>{t.whyTitle}</h2><p>{t.whyIntro}</p></section>

      <section className="about-trust about-panel"><div><span className="about-kicker">05</span><h2>{t.trustTitle}</h2><p>{t.trustIntro}</p></div><ul><li>{t.trust1}</li><li>{t.trust2}</li><li>{t.trust3}</li><li>{t.trust4}</li><li>{t.trust5}</li></ul><p className="about-trust-note">{t.trustNote}</p></section>

      <section className="about-partners"><div className="about-section-heading"><span className="about-kicker">06</span><h2>{t.partnerTitle}</h2><p>{t.partnerIntro}</p></div><div className="about-partner-grid">
        <article><h3>{t.partner1}</h3><p>{t.partner1Text}</p></article><article><h3>{t.partner2}</h3><p>{t.partner2Text}</p></article><article><h3>{t.partner3}</h3><p>{t.partner3Text}</p></article><article><h3>{t.partner4}</h3><p>{t.partner4Text}</p></article><article><h3>{t.partner5}</h3><p>{t.partner5Text}</p></article>
      </div></section>

      <section className="about-vision about-panel"><span className="about-kicker">07</span><h2>{t.visionTitle}</h2><p>{t.vision}</p></section>
    </div>

    <section className="about-callout"><div className="about-container"><h2>{t.callTitle}</h2><p>{t.callText}</p><a href="https://www.instagram.com/soaty2026/" target="_blank" rel="noopener noreferrer">{t.instagramCta} <span aria-hidden="true">↗</span></a></div></section>

    <footer className="soaty-footer"><div className="soaty-footer-main"><Link href={"/?lang=" + lang} aria-label="SOATY accueil"><img src="/brand/soaty-logo.svg" alt="SOATY" /></Link><strong>{t.footer}</strong><div className="soaty-social" aria-label="Réseaux sociaux"><a href="https://www.instagram.com/soaty2026/" target="_blank" rel="noopener noreferrer" aria-label="Instagram SOATY">{t.instagram}</a></div><a className="soaty-contact" href="https://www.instagram.com/soaty2026/" target="_blank" rel="noopener noreferrer">➤ {t.instagram}</a></div><div className="soaty-footer-bottom"><span>© {new Date().getFullYear()} SOATY. {t.allRights}</span><span>🇭🇹 Haïti</span></div></footer>
  </main>;
}
