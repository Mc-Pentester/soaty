import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./approved-homepage.css";
import "./about-page.css";
import "./application-design.css";
import { OfflineSyncBootstrap } from "@/app/components/offline-sync-bootstrap";
import { ServiceWorkerRegister } from "@/app/components/service-worker-register";

const publicSiteUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;\n\nexport const metadata: Metadata = {\n  ...(publicSiteUrl ? { metadataBase: new URL(publicSiteUrl) } : {}),\n  alternates: publicSiteUrl ? { canonical: "/" } : undefined,
  title: "SOATY — Sove Avni Timoun Yo",
  description: "Ensemble, soutenons l’avenir des enfants. Découvrez les campagnes SOATY et suivez les contributions validées.",
  applicationName: "SOATY",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: "/icon.svg",
    apple: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
  appleWebApp: {
    capable: true,
    title: "SOATY",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "SOATY — Ensemble pour l’avenir des enfants",
    description: "Découvrez nos campagnes, soutenez des projets utiles et suivez les contributions validées.",
    type: "website",\n    ...(publicSiteUrl ? { url: publicSiteUrl } : {}),\n    images: [{ url: "/brand/soaty-logo-stacked.svg", alt: "SOATY — Sove Avni Timoun Yo" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#176b4b",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body><ServiceWorkerRegister /><OfflineSyncBootstrap />{children}</body></html>;
}
