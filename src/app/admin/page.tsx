import Link from "next/link";
import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { getAdminDashboardSections } from "@/lib/admin-workspace";
import { resolveUiLanguage } from "@/lib/ui-language";
import { getAdminModuleDescription, getAdminModuleLabel, getAdminWorkspaceCopy } from "@/lib/admin-workspace-language";

const STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.TREASURER,
  UserRole.COLLECTOR,
  UserRole.PROJECT_MANAGER,
] as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  try {
    const user = await requireRole(STAFF_ROLES);
    const params = await searchParams;
    const lang = resolveUiLanguage(params.lang);
    const copy = getAdminWorkspaceCopy(lang);
    const sections = getAdminDashboardSections(user.role);
    const localizedHref = (href: string) => lang === "fr" ? href : `${href}?lang=${lang}`;
    const moduleCount = sections.reduce((count, section) => count + section.modules.length, 0);

    return (
      <main className="soaty-admin-dashboard">
        <header className="soaty-admin-dashboard-heading">
          <div>
            <p className="soaty-admin-eyebrow">{copy.eyebrow}</p>
            <h1>{copy.greeting}{user.name ? `, ${user.name}` : ""}</h1>
            <p>{copy.dashboardIntro}</p>
          </div>
          <Link className="soaty-admin-dashboard-site-link" href={localizedHref("/")}>{copy.siteLink}</Link>
        </header>

        <section className="soaty-admin-dashboard-intro" aria-labelledby="workspace-title">
          <div>
            <h2 id="workspace-title">{copy.sectionsTitle}</h2>
            <p>{copy.sectionsIntro}</p>
          </div>
          <span className="soaty-admin-module-count" aria-label={`${moduleCount} ${copy.accessibleSpaces}`}>
            {moduleCount} {copy.accessibleSpaces}
          </span>
        </section>

        {sections.map((section) => (
          <section className="soaty-admin-module-section" key={section.group} aria-labelledby={`group-${section.group}`}>
            <h2 id={`group-${section.group}`}>{copy.groups[section.group]}</h2>
            <div className="soaty-admin-module-grid">
              {section.modules.map((module) => (
                <Link className="soaty-admin-module-card" href={localizedHref(module.href)} key={module.href}>
                  <span className="soaty-admin-module-card-title">{getAdminModuleLabel(module.href, lang, module.label)}</span>
                  <span className="soaty-admin-module-card-description">{getAdminModuleDescription(module.href, lang, module.description)}</span>
                  <span className="soaty-admin-module-card-action">{copy.openSpace} <span aria-hidden="true">→</span></span>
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
