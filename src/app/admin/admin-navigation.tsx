"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

type NavigationItem = { href: string; label: string };

export default function AdminNavigation({ items }: { items: NavigationItem[] }) {
  const pathname = usePathname();

  return (
    <>
      <nav className="soaty-admin-nav" aria-label="Navigation de l’administration">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href + "/"));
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
      <button
        type="button"
        className="soaty-admin-signout"
        onClick={() => void signOut({ callbackUrl: "/connexion" })}
      >
        Déconnexion
      </button>
    </>
  );
}
