export const UI_LANGUAGES = ["fr", "ht", "en"] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number];

export function resolveUiLanguage(value: string | null | undefined): UiLanguage {
  return UI_LANGUAGES.includes(value as UiLanguage) ? (value as UiLanguage) : "fr";
}

export function isNavigationItemActive(pathname: string, href: string, navigationHrefs: string[] = []): boolean {
  if (pathname === href) return true;
  if (href === "/admin" || !pathname.startsWith(`${href}/`)) return false;
  return !navigationHrefs.some((candidate) =>
    candidate !== href &&
    candidate.length > href.length &&
    (pathname === candidate || pathname.startsWith(`${candidate}/`))
  );
}


export function getSignOutLabel(language: UiLanguage): string {
  return { fr: "Déconnexion", ht: "Dekonekte", en: "Sign out" }[language];
}
