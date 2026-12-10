import RegistrationForm from "./registration-form";

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  return <RegistrationForm lang={lang} />;
}
