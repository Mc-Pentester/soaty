import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getAdminModulesForRole } from "@/lib/admin-workspace";
import { ADMIN_ACCESS_ROLES } from "@/lib/roles";
import AdminNavigation from "./admin-navigation";
import AdminWorkspaceControls from "./admin-workspace-controls";

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let actor;
  try {
    actor = await requireRole(ADMIN_ACCESS_ROLES);
  } catch (error) {
    // Do not redirect every forbidden account to /superadmin: ordinary members
    // would then bounce between the two protected layouts indefinitely.
    if (error instanceof AuthorizationError) redirect("/connexion");
    throw error;
  }

  const items = getAdminModulesForRole(actor.role);
  const navigationItems = items.map(({ href, label, group }) => ({ href, label, group }));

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
      <AdminNavigation items={navigationItems} />
      <div className="soaty-admin-content">
        <AdminWorkspaceControls items={navigationItems} />
        {children}
      </div>
    </div>
  );
}
