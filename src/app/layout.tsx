import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "SOATY — Sove Avni Timoun Yo", description: "Ensemble, soutenons l’avenir des enfants." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
