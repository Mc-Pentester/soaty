import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { hasPermission, type Permission } from "@/lib/permissions";
import AdminNavigation from "./admin-navigation";

const navigation: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "Vue d’ensemble", permission: "campaigns:read" },
  { href: "/admin/campagnes", label: "Campagnes", permission: "campaigns:read" },
  { href: "/admin/donateurs", label: "Donateurs", permission: "donors:read" },
  { href: "/admin/intentions", label: "Demandes", permission: "donation-intents:read" },
  { href: "/admin/dons", label: "Registre des dons", permission: "donations:read" },
  { href: "/admin/depenses", label: "Registre des dépenses", permission: "expenses:read" },
  { href: "/admin/approbation-depenses", label: "Approbation des dépenses", permission: "expenses:approve" },
  { href: "/admin/budgets", label: "Budgets", permission: "budgets:read" },
  { href: "/admin/tresorerie", label: "Trésorerie", permission: "treasury:read" },
  { href: "/admin/tresorerie/affectations", label: "Affectations et paiements", permission: "treasury:manage" },
  { href: "/admin/tresorerie/rapprochement-bancaire", label: "Rapprochement bancaire", permission: "treasury:read" },
  { href: "/admin/rapprochement", label: "Rapprochement Tranzak", permission: "treasury:read" },
  { href: "/admin/beneficiaires", label: "Bénéficiaires", permission: "beneficiaries:read" },
  { href: "/admin/programmes-humanitaires", label: "Programmes humanitaires", permission: "programs:read" },
  { href: "/admin/aides", label: "Aides distribuées", permission: "assistance:read" },
  { href: "/admin/impact", label: "Impact", permission: "impact:read" },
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
    actor = await requireRole(STAFF_ROLES);
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/connexion");
    throw error;
  }

  const items = navigation.filter((item) => hasPermission(actor.role, item.permission));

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
