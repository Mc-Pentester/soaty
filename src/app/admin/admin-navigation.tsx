"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { isNavigationItemActive, resolveUiLanguage } from "@/lib/ui-language";
import { getAdminModuleLabel, getAdminWorkspaceCopy } from "@/lib/admin-workspace-language";
import { withUiLanguage } from "@/lib/admin-workspace-navigation";

type NavigationItem = { href: string; label: string };

export default function AdminNavigation({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const copy = getAdminWorkspaceCopy(lang);
  const navigationHrefs = items.map((item) => item.href);
  const currentSearch = searchParams.toString();

  return (
    <>
      <nav className="soaty-admin-nav" aria-label={copy.navigation}>
        {items.map((item) => {
          const active = isNavigationItemActive(pathname, item.href, navigationHrefs);
          return (
            <Link key={item.href} href={withUiLanguage(item.href, lang, currentSearch)}
              aria-current={active ? "page" : undefined} className={active ? "is-active" : undefined}>
              {getAdminModuleLabel(item.href, lang, item.label)}
            </Link>
          );
        })}
      </nav>
      <div className="soaty-admin-actions">\n        <Link href={withUiLanguage("/changer-mot-de-passe", lang)} className="soaty-admin-signout">Changer mon mot de passe</Link>
        <button type="button" className="soaty-admin-signout"
          onClick={() => void signOut({ callbackUrl: withUiLanguage("/connexion", lang) })}>
          {copy.signOut}
        </button>
      </div>
    </>
  );
}
