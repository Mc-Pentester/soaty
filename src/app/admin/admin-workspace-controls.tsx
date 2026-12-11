"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { getAdminModuleLabel } from "@/lib/admin-workspace-language";
import { getContextualWorkspaceLinks, withUiLanguage, type WorkspaceNavigationItem } from "@/lib/admin-workspace-navigation";

const COPY = {
  fr: { back: "Retour à l’espace de travail", related: "Autres tâches de votre équipe", language: "Langue de l’interface", current: "Page actuelle" },
  ht: { back: "Retounen nan espas travay la", related: "Lòt travay ekip ou a", language: "Lang koòdone a", current: "Paj aktyèl la" },
  en: { back: "Back to your workspace", related: "Other tasks for your team", language: "Interface language", current: "Current page" },
} as const;

export default function AdminWorkspaceControls({ items }: { items: WorkspaceNavigationItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const copy = COPY[lang];
  const currentSearch = searchParams.toString();
  const related = getContextualWorkspaceLinks(pathname, items);

  return (
    <section className="soaty-admin-workspace-controls" aria-label={copy.current}>
      <div className="soaty-admin-workspace-controls-top">
        <Link href={withUiLanguage("/admin", lang)}>{copy.back}</Link>
        <label>
          <span>{copy.language}</span>
          <select value={lang} onChange={(event) => window.location.assign(withUiLanguage(pathname, resolveUiLanguage(event.target.value), currentSearch))}>
            <option value="fr">Français</option>
            <option value="ht">Kreyòl ayisyen</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      {related.length > 0 && (
        <div className="soaty-admin-related-workspaces">
          <span>{copy.related}</span>
          <nav aria-label={copy.related}>
            {related.map((item) => <Link key={item.href} href={withUiLanguage(item.href, lang, currentSearch)}>{getAdminModuleLabel(item.href, lang, item.label)}</Link>)}
          </nav>
        </div>
      )}
    </section>
  );
}
