import type { MetadataRoute } from "next";

const publicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  if (!publicUrl) return [];

  const base = publicUrl.replace(/\/$/, "");
  const pages = [
    { path: "/", priority: 1, changeFrequency: "weekly" as const },
    { path: "/a-propos", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/campagnes", priority: 0.9, changeFrequency: "daily" as const },
  ];

  return pages.map(({ path, priority, changeFrequency }) => ({
    url: `${base}${path}`,
    changeFrequency,
    priority,
  }));
}
