import type { UiLanguage } from "./ui-language";

export type WorkspaceNavigationItem = { href: string; label: string; group: string };

export function withUiLanguage(href: string, language: UiLanguage, currentSearch = ""): string {
  const params = new URLSearchParams(currentSearch);
  params.set("lang", language);
  return `${href}?${params.toString()}`;
}

export function getContextualWorkspaceLinks(
  pathname: string,
  items: readonly WorkspaceNavigationItem[],
  limit = 3,
): WorkspaceNavigationItem[] {
  const current = [...items]
    .filter((item) => item.href !== "/admin" && (pathname === item.href || pathname.startsWith(item.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!current) return items.filter((item) => item.href !== "/admin").slice(0, limit);
  return items.filter((item) => item.group === current.group && item.href !== current.href && item.href !== "/admin").slice(0, limit);
}
