import Link from "next/link";

const messages = {
  success: { title: "Adresse confirmée", body: "Votre adresse e-mail est vérifiée. Vous pouvez maintenant vous connecter à votre espace donateur." },
  expired: { title: "Lien expiré", body: "Ce lien de confirmation a expiré. Retournez à l’inscription pour demander un nouvel e-mail de confirmation." },
  invalid: { title: "Lien invalide ou déjà utilisé", body: "Ce lien n’est plus valide. Si votre adresse n’est pas encore confirmée, demandez un nouvel e-mail." },
  error: { title: "Vérification indisponible", body: "Nous n’avons pas pu vérifier votre adresse pour le moment. Réessayez plus tard." },
};

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const message = messages[status as keyof typeof messages] ?? messages.invalid;
  return (
    <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "10vh 20px" }}>
      <section style={{ maxWidth: 520, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 30 }}>
        <a href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 28 }} />
        <h1 style={{ color: "#173b59", fontSize: 28 }}>{message.title}</h1>
        <p style={{ color: "#65736b", lineHeight: 1.7 }}>{message.body}</p>
        <Link href={status === "success" ? "/connexion" : "/inscription"} style={{ display: "inline-block", marginTop: 16, padding: "12px 16px", borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700, textDecoration: "none" }}>
          {status === "success" ? "Se connecter" : "Retour à l’inscription"}
        </Link>
      </section>
    </main>
  );
}
