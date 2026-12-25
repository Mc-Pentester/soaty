import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import PublicSocialLinks from "@/app/components/public-social-links";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Toutes les campagnes | SOATY",
  description: "Découvrez toutes les campagnes publiques de SOATY et suivez les contributions validées.",
  alternates: (process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL)
    ? { canonical: "/campagnes" }
    : undefined,
  openGraph: {
    title: "Toutes les campagnes | SOATY",
    description: "Découvrez les initiatives publiques de SOATY et choisissez celles que vous souhaitez soutenir.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

const photos = [
  "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=85",
  "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=85",
  "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=900&q=85",
];

const copy = {
  fr: {
    title: "Toutes nos campagnes", intro: "Découvrez les initiatives publiques de SOATY et choisissez celles que vous souhaitez soutenir.",
    home: "Retour à l’accueil", donate: "Faire un don", view: "Voir la campagne", goal: "Objectif",
    raised: "collectés", donations: "dons validés", remaining: "jours restants", upcoming: "À venir",
    starts: "Démarre le", empty: "Aucune campagne publique n’est disponible pour le moment.",
    emptyNote: "Revenez bientôt pour découvrir les prochaines initiatives de SOATY.",
    note: "Les montants affichés correspondent uniquement aux dons validés dans la devise de chaque campagne.",
  },
  ht: {
    title: "Tout kanpay nou yo", intro: "Dekouvri inisyativ piblik SOATY yo epi chwazi sa ou vle soutni.",
    home: "Retounen nan akèy", donate: "Fè yon don", view: "Gade kanpay la", goal: "Objektif",
    raised: "ranmase", donations: "don valide", remaining: "jou ki rete", upcoming: "Ap vini",
    starts: "Kòmanse", empty: "Pa gen kanpay piblik ki disponib pou kounye a.",
    emptyNote: "Retounen byento pou dekouvri pwochen inisyativ SOATY yo.",
    note: "Montan yo montre sèlman don ki valide nan lajan chak kanpay la.",
  },
  en: {
    title: "All campaigns", intro: "Explore SOATY’s public initiatives and choose the ones you would like to support.",
    home: "Back to home", donate: "Donate", view: "View campaign", goal: "Goal",
    raised: "raised", donations: "validated donations", remaining: "days remaining", upcoming: "Coming soon",
    starts: "Starts on", empty: "No public campaigns are available right now.",
    emptyNote: "Come back soon to discover SOATY’s next initiatives.",
    note: "Amounts shown include only validated donations in each campaign’s currency.",
  },
} as const;

function money(minor: bigint, currency: "HTG" | "USD", lang: string) {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-HT", {
    style: "currency", currency, maximumFractionDigits: 2,
  }).format(Number(minor) / 100);
}

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  const t = copy[lang];
  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: {
      status: "PUBLISHED",
      active: true,
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true, slug: true, title: true, description: true, coverImageUrl: true,
      targetMinor: true, targetCurrency: true, startsAt: true, endsAt: true,
    },
  });
  const totals = campaigns.length ? await prisma.donation.groupBy({
    by: ["campaignId", "currency"],
    where: { campaignId: { in: campaigns.map((campaign) => campaign.id) }, status: "VALIDATED" },
    _sum: { amountMinor: true },
    _count: { _all: true },
  }) : [];

  return (
    <main className="soaty-home soaty-all-campaigns" id="top">
      <header className="soaty-header">
        <div className="soaty-header-inner">
          <Link href={"/?lang=" + lang} className="soaty-brand" aria-label="SOATY accueil">
            <img src="/brand/soaty-logo.svg" alt="SOATY — Sove Avni Timoun Yo" />
          </Link>
          <nav className="soaty-all-campaigns-nav" aria-label="Navigation principale">
            <Link href={"/?lang=" + lang + "#top"}>{t.home}</Link>
            <Link href={"/?lang=" + lang + "#mission"}>{lang === "en" ? "About SOATY" : lang === "ht" ? "Sou SOATY" : "À propos"}</Link>
          </nav>
          <div className="soaty-header-tools">
            <div className="soaty-languages" aria-label="Langue">
              <Link href="/campagnes?lang=fr" aria-current={lang === "fr" ? "page" : undefined}>FR</Link>
              <Link href="/campagnes?lang=ht" aria-current={lang === "ht" ? "page" : undefined}>HT</Link>
              <Link href="/campagnes?lang=en" aria-current={lang === "en" ? "page" : undefined}>EN</Link>
            </div>
            <Link className="soaty-donate" href={"/don?lang=" + lang}>♥ <span>{t.donate}</span></Link>
          </div>
        </div>
      </header>

      <section className="soaty-all-campaigns-heading">
        <p className="soaty-all-campaigns-eyebrow">SOATY · {lang === "en" ? "OUR INITIATIVES" : lang === "ht" ? "INISYATIV NOU YO" : "NOS INITIATIVES"}</p>
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
        <span className="soaty-all-campaigns-count">{campaigns.length} {lang === "en" ? "public campaigns" : lang === "ht" ? "kanpay piblik" : "campagne(s) publique(s)"}</span>
      </section>

      <section className="soaty-campaigns soaty-all-campaigns-list" aria-label={t.title}>
        {campaigns.length === 0 ? (
          <div className="soaty-empty">
            <div className="soaty-empty-illustration" aria-hidden="true"><span>♥</span><i></i><i></i></div>
            <div><strong>{t.empty}</strong><p>{t.emptyNote}</p></div>
          </div>
        ) : (
          <div className="soaty-campaign-grid">
            {campaigns.map((campaign, index) => {
              const stat = totals.find((item) => item.campaignId === campaign.id && item.currency === campaign.targetCurrency);
              const collected = stat?._sum.amountMinor ?? 0n;
              const count = stat?._count._all ?? 0;
              const percent = campaign.targetMinor > 0n
                ? Math.min(100, Number(collected * 100n / campaign.targetMinor))
                : 0;
              const days = campaign.endsAt
                ? Math.max(0, Math.ceil((campaign.endsAt.getTime() - now.getTime()) / 86400000))
                : null;
              const upcoming = campaign.startsAt !== null && campaign.startsAt.getTime() > now.getTime();
              const startsOn = campaign.startsAt?.toLocaleDateString(
                lang === "en" ? "en-US" : "fr-HT",
                { day: "numeric", month: "long", year: "numeric" },
              );
              const href = "/campagnes/" + (campaign.slug ?? campaign.id) + "?lang=" + lang;

              return (
                <article className="soaty-campaign-card" key={campaign.id}>
                  <Link className="soaty-campaign-image" href={href} aria-label={campaign.title}>
                    <img src={campaign.coverImageUrl || photos[index % photos.length]} alt="" loading="lazy" />
                  </Link>
                  <div className="soaty-campaign-content">
                    <h2>{campaign.title}</h2>
                    <p>{campaign.description}</p>
                    <div className="soaty-progress" role="progressbar" aria-label={lang === "en" ? "Fundraising progress" : lang === "ht" ? "Pwogrè koleksyon an" : "Progression de la collecte"} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                      <span style={{ width: percent + "%" }} />
                    </div>
                    <div className="soaty-progress-line"><strong>{percent}%</strong><span>{money(collected, campaign.targetCurrency, lang)} / {money(campaign.targetMinor, campaign.targetCurrency, lang)}</span></div>
                    <div className="soaty-campaign-meta">
                      <span>♟ {count} {t.donations}</span>
                      {upcoming ? <span>▣ {t.upcoming} · {t.starts} {startsOn}</span> : days !== null ? <span>▣ {days} {t.remaining}</span> : null}
                    </div>
                    <Link className="soaty-card-donate" href={href}>{t.view} <span>→</span></Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <p className="soaty-all-campaigns-note">{t.note}</p>
        <div className="soaty-campaigns-more">
          <Link href={"/?lang=" + lang + "#campagnes"} className="soaty-campaigns-more-link">
            {lang === "en" ? "Back to homepage" : lang === "ht" ? "Retounen nan paj akèy la" : "Retour à l’accueil"} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <footer className="soaty-footer">
        <div className="soaty-footer-main">
          <Link href={"/?lang=" + lang} aria-label="SOATY accueil"><img src="/brand/soaty-logo.svg" alt="SOATY" /></Link>
          <strong>{lang === "en" ? "Together for a strong and responsible youth" : lang === "ht" ? "Ansanm pou yon jènès solidè ak responsab" : "Ensemble pour une jeunesse forte et responsable"}</strong>
          <PublicSocialLinks />
        </div>
        <div className="soaty-footer-bottom"><span>© {new Date().getFullYear()} SOATY.</span><span>🇭🇹 Haïti</span></div>
      </footer>
    </main>
  );
}
