import type { MetadataRoute } from "next";

const configuredPublicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;

export default function robots(): MetadataRoute.Robots {
  let sitemap: string | undefined;
  if (configuredPublicUrl) {
    try {
      const base = new URL(configuredPublicUrl);
      if (base.protocol === "https:" || base.protocol === "http:") {
        sitemap = new URL("/sitemap.xml", base).toString();
      }
    } catch {
      // No sitemap URL is emitted until a valid public domain is configured.
    }
  }

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/a-propos", "/campagnes"],
      disallow: [
        "/admin/",
        "/superadmin/",
        "/api/",
        "/connexion",
        "/inscription",
        "/compte/",
        "/espace/",
        "/espace-partenaire/",
        "/inscription-partenaire",
        "/changer-mot-de-passe",
        "/mot-de-passe-oublie",
        "/reinitialiser-mot-de-passe",
        "/verifier-email",
        "/paiement/",
      ],
    },
    ...(sitemap ? { sitemap } : {}),
  };
}
