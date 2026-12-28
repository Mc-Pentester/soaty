import PartnerRegistrationForm from "./partner-registration-form";

export const metadata = { title: "Inscription partenaire | SOATY", robots: { index: false, follow: false } };

export default async function InscriptionPartenairePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  const token = typeof params.token === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(params.token) ? params.token : "";
  return <PartnerRegistrationForm token={token} />;
}
