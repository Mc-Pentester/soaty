"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { isNavigationItemActive } from "@/lib/ui-language";

type NavigationItem = { href: string; label: string };

export default function AdminNavigation({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname();
  const navigationHrefs = items.map((item) => item.href);

  return (
    <>
      <nav className="soaty-admin-nav" aria-label="Navigation de l’administration">
        {items.map((item) => {
          const active = isNavigationItemActive(pathname, item.href, navigationHrefs);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={active ? "is-active" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="soaty-admin-actions">
        <button
          type="button"
          className="soaty-admin-signout"
          onClick={() => void signOut({ callbackUrl: "/connexion" })}
        >
          Déconnexion
        </button>
      </div>
    </>
  );
}
