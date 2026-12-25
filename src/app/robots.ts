import type { MetadataRoute } from "next";

const publicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/a-propos", "/campagnes"],
      disallow: ["/admin/", "/superadmin/", "/api/", "/connexion", "/auth/"],
    },
    ...(publicUrl ? { sitemap: `${publicUrl.replace(/\/$/, "")}/sitemap.xml` } : {}),
  };
}
