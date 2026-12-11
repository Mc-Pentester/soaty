import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireSuperadmin } from "@/lib/authorization";

export default async function SuperadminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let actor;
  try {
    actor = await requireSuperadmin();
  } catch (error) {
    if (error instanceof AuthorizationError) redirect(error.message === "UNAUTHENTICATED" ? "/connexion" : "/admin");
    throw error;
  }

  return (
    <div className="soaty-admin-shell">
      <header className="soaty-admin-header">
        <Link href="/" className="soaty-admin-brand" aria-label="SOATY — retour à l’accueil">
          <img src="/brand/soaty-logo.svg" alt="SOATY" />
          <span>Administration de la plateforme</span>
        </Link>
        <div className="soaty-admin-user">
          <span>Superadministrateur : <strong>{actor.name || actor.email}</strong></span>
          <Link href="/">Voir le site</Link>
        </div>
      </header>
      <div className="soaty-admin-content">{children}</div>
    </div>
  );
}
