import VerifyEmailClient from "./verify-email-client";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string; lang?: string }>;
}) {
  const params = await searchParams;
  const lang = params.lang === "ht" || params.lang === "en" ? params.lang : "fr";
  return <VerifyEmailClient token={params.token ?? ""} initialStatus={params.status ?? ""} lang={lang} />;
}
