import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import type { Permission } from "@/lib/permissions";
import AdminNavigation from "./admin-navigation";

const navigation: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "Vue d’ensemble", permission: "donors:read" },
  { href: "/admin/campagnes", label: "Campagnes", permission: "campaigns:read" },
  { href: "/admin/donateurs", label: "Donateurs", permission: "donors:read" },
  { href: "/admin/intentions", label: "Demandes", permission: "donation-intents:read" },
  { href: "/admin/dons", label: "Registre des dons", permission: "donations:read" },
  { href: "/admin/rapports", label: "Rapports", permission: "reports:read" },
  { href: "/admin/utilisateurs", label: "Équipe", permission: "users:manage" },
];

const STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.TREASURER,
  UserRole.COLLECTOR,
  UserRole.PROJECT_MANAGER,
] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let actor;
  try {
    // Re-read the active account and current role from PostgreSQL. A stale JWT
    // must not keep a deactivated or downgraded staff member in the admin UI.
    actor = await requireRole(STAFF_ROLES);
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/connexion");
    throw error;
  }

  const items = navigation.filter((item) => {
    // The authoritative role comes from the database-backed authorization check.
    return actor.role === UserRole.ADMIN
      ? true
      : item.permission !== "users:manage" && actor.role !== UserRole.MEMBER;
  });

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
