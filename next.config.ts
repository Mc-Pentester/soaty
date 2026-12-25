import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
    : []),
];

const privateWorkspaceHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    const legacyUrl = process.env.SOATY_LEGACY_URL;
    const publicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;
    if (!legacyUrl || !publicUrl) return [];

    const legacy = new URL(legacyUrl);
    const destination = new URL(publicUrl);
    if (legacy.hostname === destination.hostname) return [];

    return [{
      source: "/:path*",
      has: [{ type: "host", value: legacy.host }],
      destination: `${destination.origin}/:path*`,
      permanent: true,
    }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      },
      {
        source: "/admin/:path*",
        headers: privateWorkspaceHeaders,
      },
      {
        source: "/superadmin/:path*",
        headers: privateWorkspaceHeaders,
      },
    ];
  },
};

export default nextConfig;
