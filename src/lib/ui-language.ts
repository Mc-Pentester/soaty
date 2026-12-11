export const UI_LANGUAGES = ["fr", "ht", "en"] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number];

export function resolveUiLanguage(value: string | null | undefined): UiLanguage {
  return UI_LANGUAGES.includes(value as UiLanguage) ? (value as UiLanguage) : "fr";
}

export function isNavigationItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
}
