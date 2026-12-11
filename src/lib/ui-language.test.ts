import { describe, expect, it } from "vitest";
import { getSignOutLabel, isNavigationItemActive, resolveUiLanguage } from "./ui-language";

describe("UI language selection", () => {
  it.each([
    ["fr", "fr"], ["ht", "ht"], ["en", "en"],
  ])("accepts the supported language %s", (value, expected) => {
    expect(resolveUiLanguage(value)).toBe(expected);
  });

  it.each([undefined, null, "", "es", "FR"])("falls back safely for %s", (value) => {
    expect(resolveUiLanguage(value)).toBe("fr");
  });
});

describe("administration navigation state", () => {
  const hrefs = ["/admin", "/admin/tresorerie", "/admin/tresorerie/affectations", "/admin/dons"];

  it("marks an exact route as active", () => {
    expect(isNavigationItemActive("/admin/dons", "/admin/dons", hrefs)).toBe(true);
  });

  it("keeps a parent section active on nested routes without a more specific item", () => {
    expect(isNavigationItemActive("/admin/tresorerie/controles-physiques", "/admin/tresorerie", hrefs)).toBe(true);
  });

  it("marks only the most specific navigation item as the current page", () => {
    expect(isNavigationItemActive("/admin/tresorerie/affectations", "/admin/tresorerie", hrefs)).toBe(false);
    expect(isNavigationItemActive("/admin/tresorerie/affectations", "/admin/tresorerie/affectations", hrefs)).toBe(true);
  });

  it("does not mark the dashboard active on every administration route", () => {
    expect(isNavigationItemActive("/admin/dons", "/admin", hrefs)).toBe(false);
  });

  it("does not confuse sibling route prefixes", () => {
    expect(isNavigationItemActive("/admin/donateurs-archives", "/admin/donateurs", hrefs)).toBe(false);
  });
});


describe("localized sign-out label", () => {
  it.each([
    ["fr", "Déconnexion"], ["ht", "Dekonekte"], ["en", "Sign out"],
  ] as const)("returns the expected label for %s", (language, label) => {
    expect(getSignOutLabel(language)).toBe(label);
  });
});
