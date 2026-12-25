import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

const configuredPublicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!configuredPublicUrl) return [];

  let base: URL;
  try {
    base = new URL(configuredPublicUrl);
    if (base.protocol !== "https:" && base.protocol !== "http:") return [];
  } catch {
    return [];
  }

  const now = new Date();
  const campaigns = await prisma.campaign.findMany({
    where: {
      status: "PUBLISHED",
      active: true,
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    select: { id: true, slug: true, createdAt: true },
  });

  const staticPages = [
    { path: "/", priority: 1, changeFrequency: "weekly" as const },
    { path: "/a-propos", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/campagnes", priority: 0.9, changeFrequency: "daily" as const },
  ];

  return [
    ...staticPages.map(({ path, priority, changeFrequency }) => ({
      url: new URL(path, base).toString(),
      changeFrequency,
      priority,
    })),
    ...campaigns.map((campaign) => ({
      url: new URL(`/campagnes/${campaign.slug ?? campaign.id}`, base).toString(),
      lastModified: campaign.createdAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
