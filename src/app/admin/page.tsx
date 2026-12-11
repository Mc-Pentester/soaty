import Link from "next/link";
import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getAdminDashboardSections } from "@/lib/admin-workspace";

const STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.TREASURER,
  UserRole.COLLECTOR,
  UserRole.PROJECT_MANAGER,
] as const;

export default async function AdminPage() {
  try {
    const user = await requireRole(STAFF_ROLES);
    const sections = getAdminDashboardSections(user.role);

    return (
      <main className="soaty-admin-dashboard">
        <header className="soaty-admin-dashboard-heading">
          <div>
            <p className="soaty-admin-eyebrow">Espace de travail SOATY</p>
            <h1>Bonjour{user.name ? `, ${user.name}` : ""}</h1>
            <p>Retrouvez ici les outils disponibles pour votre rôle. Les accès sont contrôlés individuellement par le serveur.</p>
          </div>
          <Link className="soaty-admin-dashboard-site-link" href="/">Voir le site public</Link>
        </header>

        <section className="soaty-admin-dashboard-intro" aria-labelledby="workspace-title">
          <div>
            <h2 id="workspace-title">Vos espaces de travail</h2>
            <p>Choisissez un espace pour poursuivre vos tâches. Les informations financières restent séparées par devise et selon vos autorisations.</p>
          </div>
          <span className="soaty-admin-module-count" aria-label={`${sections.reduce((count, section) => count + section.modules.length, 0)} espaces accessibles`}>
            {sections.reduce((count, section) => count + section.modules.length, 0)} espaces accessibles
          </span>
        </section>

        {sections.map((section) => (
          <section className="soaty-admin-module-section" key={section.group} aria-labelledby={`group-${section.group}`}>
            <h2 id={`group-${section.group}`}>{section.group}</h2>
            <div className="soaty-admin-module-grid">
              {section.modules.map((module) => (
                <Link className="soaty-admin-module-card" href={module.href} key={module.href}>
                  <span className="soaty-admin-module-card-title">{module.label}</span>
                  <span className="soaty-admin-module-card-description">{module.description}</span>
                  <span className="soaty-admin-module-card-action">Ouvrir l’espace <span aria-hidden="true">→</span></span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
    );
  } catch (error) {
    if (error instanceof AuthorizationError && error.message === "UNAUTHENTICATED") redirect("/connexion");
    redirect("/");
  }
}
