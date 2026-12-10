import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { hasPermission, type Permission } from "@/lib/permissions";

const navigation: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "Vue d’ensemble", permission: "donors:read" },
  { href: "/admin/campagnes", label: "Campagnes", permission: "campaigns:read" },
  { href: "/admin/donateurs", label: "Donateurs", permission: "donors:read" },
  { href: "/admin/intentions", label: "Demandes", permission: "donation-intents:read" },
  { href: "/admin/dons", label: "Registre des dons", permission: "donations:read" },
  { href: "/admin/rapports", label: "Rapports", permission: "reports:read" },
  { href: "/admin/utilisateurs", label: "Équipe", permission: "users:manage" },
];

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.role) redirect("/connexion");

  const role = session.user.role as UserRole;
  const items = navigation.filter((item) => hasPermission(role, item.permission));

  return (
    <div className="soaty-admin-shell">
      <header className="soaty-admin-header">
        <Link href="/" className="soaty-admin-brand" aria-label="SOATY — retour à l’accueil">
          <img src="/brand/soaty-logo.svg" alt="SOATY" />
          <span>Administration</span>
        </Link>
        <div className="soaty-admin-user">
          <span>Connecté : <strong>{session.user.name || session.user.email}</strong></span>
          <Link href="/">Voir le site</Link>
        </div>
      </header>
      <nav className="soaty-admin-nav" aria-label="Navigation de l’administration">
        {items.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
      </nav>
      <div className="soaty-admin-content">{children}</div>
    </div>
  );
}
