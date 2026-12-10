import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import SignOutButton from "./sign-out-button";

export default async function ComptePage() {
  try {
    const member = await requireRole(["MEMBER"]);
    return (
      <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "8vh 20px" }}>
        <section style={{ maxWidth: 760, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 30 }}>
          <Link href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 28 }} />
          <p style={{ color: "#176b4b", fontSize: 11, fontWeight: 800, letterSpacing: ".14em", textTransform: "uppercase" }}>Espace donateur</p>
          <h1 style={{ fontSize: 32, color: "#173b59", margin: "8px 0" }}>Bienvenue, {member.name}</h1>
          <p style={{ color: "#65736b", lineHeight: 1.7 }}>Votre compte SOATY est actif. Vous pouvez soutenir les campagnes avec ou sans connexion. Le suivi des dons et les reçus liés au compte ne sont pas encore disponibles.</p>
          <div style={{ marginTop: 24, padding: 18, borderRadius: 9, background: "#f2f6f0" }}>
            <h2 style={{ fontSize: 16, margin: "0 0 8px", color: "#173b59" }}>Mes informations</h2>
            <p style={{ margin: 0, fontSize: 13, color: "#65736b" }}>Nom : {member.name}</p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#65736b" }}>Courriel : {member.email}</p>
          </div>
          <p style={{ marginTop: 22, fontSize: 12, color: "#65736b", lineHeight: 1.6 }}>La création d’un compte ne conditionne jamais la possibilité de faire un don. Les dons ne sont pas encore rattachés automatiquement à ce compte et aucun historique personnel ni reçu lié au compte n’est actuellement disponible. Votre adresse e-mail a été vérifiée pour permettre l’activation de votre compte.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 22 }}>
            <Link href="/" style={{ display: "inline-block", padding: "12px 16px", borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700, textDecoration: "none" }}>Découvrir les campagnes</Link>
            <SignOutButton />
          </div>
        </section>
      </main>
    );
  } catch (error) {
    if (error instanceof AuthorizationError && error.message === "UNAUTHENTICATED") redirect("/connexion");
    redirect("/");
  }
}
