import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./approved-homepage.css";
import "./about-page.css";
import "./application-design.css";
import { OfflineSyncBootstrap } from "@/app/components/offline-sync-bootstrap";
import { ServiceWorkerRegister } from "@/app/components/service-worker-register";

const configuredPublicUrl = process.env.SOATY_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;
const metadataBase = (() => {
  if (!configuredPublicUrl) return undefined;
  try {
    const parsed = new URL(configuredPublicUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed : undefined;
  } catch {
    return undefined;
  }
})();

export const metadata: Metadata = {
  ...(metadataBase ? { metadataBase } : {}),
  title: "SOATY — Sove Avni Timoun Yo",
  description: "Ensemble, soutenons l’avenir des enfants. Découvrez les campagnes SOATY et suivez les contributions validées.",
  applicationName: "SOATY",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    title: "SOATY",
    statusBarStyle: "default",
  },
  twitter: { card: "summary_large_image" },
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
