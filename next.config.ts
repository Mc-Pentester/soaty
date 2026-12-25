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
  poweredByHeader: false,\n  async redirects() {\n    const legacyUrl = process.env.SOATY_LEGACY_URL;\n    const publicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;\n    if (!legacyUrl || !publicUrl) return [];\n\n    const legacy = new URL(legacyUrl);\n    const destination = new URL(publicUrl);\n    if (legacy.hostname === destination.hostname) return [];\n\n    return [{\n      source: "/:path*",\n      has: [{ type: "host", value: legacy.host }],\n      destination: `${destination.origin}/:path*`,\n      permanent: true,\n    }];\n  },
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
