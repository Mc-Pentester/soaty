import type { Metadata } from "next";
import "./globals.css";
import "./approved-homepage.css";
import "./application-design.css";

export const metadata: Metadata = {
  title: "SOATY — Sove Avni Timoun Yo",
  description: "Ensemble, soutenons l’avenir des enfants. Découvrez les campagnes SOATY et suivez les contributions validées.",
  applicationName: "SOATY",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
  openGraph: {
    title: "SOATY — Ensemble pour l’avenir des enfants",
    description: "Découvrez nos campagnes, soutenez des projets utiles et suivez les contributions validées.",
    type: "website"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
