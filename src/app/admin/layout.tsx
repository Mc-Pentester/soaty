import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getAdminModulesForRole } from "@/lib/admin-workspace";
import AdminNavigation from "./admin-navigation";

const STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.TREASURER,
  UserRole.COLLECTOR,
  UserRole.PROJECT_MANAGER,
] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let actor;
  try {
    actor = await requireRole(STAFF_ROLES);
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/connexion");
    throw error;
  }

  const items = getAdminModulesForRole(actor.role);

  return (
    <div className="soaty-admin-shell">
      <header className="soaty-admin-header">
        <Link href="/" className="soaty-admin-brand" aria-label="SOATY — retour à l’accueil">
          <img src="/brand/soaty-logo.svg" alt="SOATY" />
          <span>Administration</span>
        </Link>
        <div className="soaty-admin-user">
          <span>Connecté : <strong>{actor.name || actor.email}</strong></span>
          <Link href="/">Voir le site</Link>
        </div>
      </header>
      <AdminNavigation items={items.map(({ href, label }) => ({ href, label }))} />
      <div className="soaty-admin-content">{children}</div>
    </div>
  );
}
