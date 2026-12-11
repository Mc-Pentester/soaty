"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { isNavigationItemActive, resolveUiLanguage } from "@/lib/ui-language";
import { getAdminModuleLabel, getAdminWorkspaceCopy } from "@/lib/admin-workspace-language";

type NavigationItem = { href: string; label: string };

export default function AdminNavigation({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const copy = getAdminWorkspaceCopy(lang);
  const navigationHrefs = items.map((item) => item.href);
  const withLanguage = (href: string) => lang === "fr" ? href : `${href}?lang=${lang}`;

  return (
    <>
      <nav className="soaty-admin-nav" aria-label={copy.navigation}>
        {items.map((item) => {
          const active = isNavigationItemActive(pathname, item.href, navigationHrefs);
          return (
            <Link key={item.href} href={withLanguage(item.href)}
              aria-current={active ? "page" : undefined} className={active ? "is-active" : undefined}>
              {getAdminModuleLabel(item.href, lang, item.label)}
            </Link>
          );
        })}
      </nav>
      <div className="soaty-admin-actions">
        <label>
          <span className="sr-only">Langue / Language / Lang</span>
          <select aria-label="Langue / Language / Lang" value={lang}
            onChange={(event) => { window.location.assign(`${pathname}?lang=${event.target.value}`); }}>
            <option value="fr">Français</option>
            <option value="ht">Kreyòl</option>
            <option value="en">English</option>
          </select>
        </label>
        <button type="button" className="soaty-admin-signout"
          onClick={() => void signOut({ callbackUrl: "/connexion" })}>
          {copy.signOut}
        </button>
      </div>
    </>
  );
}
