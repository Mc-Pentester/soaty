import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DonationIntentForm from "@/app/components/donation-intent-form";
import PublicSocialLinks from "@/app/components/public-social-links";

export const dynamic = "force-dynamic";

function money(minor: bigint, currency: "HTG" | "USD", lang: string) {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-HT", { style: "currency", currency }).format(Number(minor) / 100);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const campaign = await prisma.campaign.findFirst({
    where: { OR: [{ id }, { slug: id }], status: "PUBLISHED", active: true },
    select: { title: true, summary: true, description: true, coverImageUrl: true, slug: true },
  });
  if (!campaign) return { title: "Campagne SOATY" };
  const description = campaign.summary || campaign.description.slice(0, 160);
  const configuredPublicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;
  return {
    title: campaign.title + " | SOATY",
    description,
    alternates: configuredPublicUrl
      ? { canonical: "/campagnes/" + (campaign.slug ?? id) }
      : undefined,
    openGraph: { title: campaign.title, description, type: "article", images: campaign.coverImageUrl ? [campaign.coverImageUrl] : undefined },
    twitter: { card: "summary_large_image", title: campaign.title, description, images: campaign.coverImageUrl ? [campaign.coverImageUrl] : undefined },
  };
}

export default async function CampaignDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const lang = query.lang === "ht" || query.lang === "en" ? query.lang : "fr";
  const now = new Date();
  const campaign = await prisma.campaign.findFirst({
    where: { OR: [{ id }, { slug: id }], status: "PUBLISHED", active: true, AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
    select: { id: true, slug: true, title: true, summary: true, description: true, category: true, location: true, beneficiarySummary: true, needs: true, objectives: true, milestones: true, coverImageUrl: true, galleryUrls: true, targetMinor: true, targetCurrency: true, startsAt: true, endsAt: true }
  });
  if (!campaign) notFound();
  const total = await prisma.donation.aggregate({ where: { campaignId: campaign.id, currency: campaign.targetCurrency, status: "VALIDATED" }, _sum: { amountMinor: true }, _count: { _all: true } });
  const collected = total._sum.amountMinor ?? 0n;
  const pct = campaign.targetMinor > 0n ? Math.min(100, Number(collected * 100n / campaign.targetMinor)) : 0;
  const content = {
    fr: { back: "Toutes les campagnes", label: "Campagne SOATY", goal: "Objectif de collecte", raised: "Montant validé", donors: "dons validés", progress: "de l’objectif atteint", about: "À propos de ce projet", contribute: "Comment contribuer", unavailable: "Les paiements en ligne ne sont pas encore activés. Contactez l’équipe SOATY pour connaître les modalités de contribution.", note: "Les montants présentés correspondent aux dons validés dans cette devise. Aucun taux de conversion n’est appliqué.", dates: "Période de collecte", ongoing: "Campagne ouverte", start: "Début", end: "Fin", upcoming: "Cette campagne n’a pas encore commencé. Les contributions seront ouvertes à partir du" },
    ht: { back: "Tout kanpay yo", label: "Kanpay SOATY", goal: "Objektif koleksyon", raised: "Montan valide", donors: "don valide", progress: "nan objektif la reyalize", about: "Konsènan pwojè sa a", contribute: "Kijan pou kontribye", unavailable: "Peman sou entènèt poko aktive. Kontakte ekip SOATY pou konnen kijan ou ka kontribye.", note: "Montan yo se don ki valide nan menm lajan an. Nou pa fè okenn konvèsyon.", dates: "Peryòd koleksyon", ongoing: "Kanpay la ouvè", start: "Kòmansman", end: "Fen", upcoming: "Kanpay sa a poko kòmanse. Ou ap kapab kontribye apati" },
    en: { back: "All campaigns", label: "SOATY campaign", goal: "Fundraising goal", raised: "Validated amount", donors: "validated donations", progress: "of goal reached", about: "About this project", contribute: "How to contribute", unavailable: "Online payments are not enabled yet. Contact the SOATY team for available contribution options.", note: "Figures show validated donations in this currency only. No currency conversion is applied.", dates: "Campaign period", ongoing: "Campaign open", start: "Starts", end: "Ends", upcoming: "This campaign has not started yet. Contributions will open on" }
  }[lang];
  const date = (value: Date | null) => value ? value.toLocaleDateString(lang === "en" ? "en-US" : "fr-HT", { day: "numeric", month: "long", year: "numeric" }) : content.ongoing;
  return <main className="detail-page">
    <div className="detail-top"><Link href={"/?lang=" + lang} className="brand brand-image" aria-label="SOATY accueil"><span className="brand-logo" aria-hidden="true" /></Link><Link href={"/?lang=" + lang} className="detail-back">← {content.back}</Link></div>
    <section className="detail-hero">
      <div className="detail-art">{campaign.coverImageUrl ? <img src={campaign.coverImageUrl} alt={"Illustration de la campagne " + campaign.title} style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:18}} /> : <><span>SOATY <b>✳</b></span><div className="detail-art-orbit" /><div className="detail-art-core">✳</div></>}</div>
      <div className="detail-copy"><p className="eyebrow"><span />{content.label}</p><h1>{campaign.title}</h1><p>{campaign.summary || campaign.description}</p>{campaign.category && <p>{campaign.category}{campaign.location ? " · " + campaign.location : ""}</p>}<div className="detail-period"><span>{content.dates}</span><strong>{date(campaign.startsAt)} — {date(campaign.endsAt)}</strong></div></div>
    </section>
    {campaign.galleryUrls.length > 0 && <section aria-label="Galerie de la campagne" style={{display:"flex",gap:12,overflowX:"auto",padding:"16px 0"}}>{campaign.galleryUrls.map((url,index)=><img key={url} src={url} alt={campaign.title + " — image " + (index+1)} loading="lazy" style={{width:240,height:160,objectFit:"cover",borderRadius:12,flex:"0 0 auto"}} />)}</section>}
    {(campaign.needs.length > 0 || campaign.objectives.length > 0 || campaign.milestones.length > 0) && <section className="detail-project-plan" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:20,padding:"24px 0"}}>
      {campaign.needs.length > 0 && <div><h2>{lang === "en" ? "Project needs" : lang === "ht" ? "Bezwen pwojè a" : "Besoins du projet"}</h2><ul>{campaign.needs.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}
      {campaign.objectives.length > 0 && <div><h2>{lang === "en" ? "Objectives" : lang === "ht" ? "Objektif yo" : "Objectifs"}</h2><ul>{campaign.objectives.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}
      {campaign.milestones.length > 0 && <div><h2>{lang === "en" ? "Project stages" : lang === "ht" ? "Etap pwojè a" : "Étapes du projet"}</h2><ol>{campaign.milestones.map((item,index)=><li key={index}>{item}</li>)}</ol></div>}
    </section>}
    <section className="detail-progress">
      <div><p className="eyebrow">{content.raised}</p><strong className="detail-raised">{money(collected, campaign.targetCurrency, lang)}</strong><p className="detail-note">{content.note}</p></div>
      <div className="detail-target"><span>{content.goal}</span><strong>{money(campaign.targetMinor, campaign.targetCurrency, lang)}</strong><div className="progress-track" role="progressbar" aria-label={content.progress} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + "%" }} /></div><div className="progress-meta"><span>{pct}% {content.progress}</span><span>{total._count._all} {content.donors}</span></div></div>
    </section>
    <section className="detail-bottom"><div><p className="eyebrow">SOATY · {content.about}</p><h2>{campaign.title}</h2><p>{campaign.description}</p>{campaign.beneficiarySummary && <p>{campaign.beneficiarySummary}</p>}</div><div id="contribuer">{campaign.startsAt && campaign.startsAt.getTime() > now.getTime() ? <p role="status" className="detail-note">{content.upcoming} <strong>{date(campaign.startsAt)}</strong>.</p> : <DonationIntentForm campaignId={campaign.id} currency={campaign.targetCurrency} language={lang} />}</div></section>
    <footer className="detail-footer">SOATY · Sove Avni Timoun Yo <PublicSocialLinks /><Link href={"/?lang=" + lang}>← {content.back}</Link></footer>
  </main>;
}
