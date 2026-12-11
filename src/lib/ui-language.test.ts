import { describe, expect, it } from "vitest";
import { isNavigationItemActive, resolveUiLanguage } from "./ui-language";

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
  it("marks an exact route as active", () => {
    expect(isNavigationItemActive("/admin/dons", "/admin/dons")).toBe(true);
  });

  it("keeps a parent section active on its nested routes", () => {
    expect(isNavigationItemActive("/admin/tresorerie/affectations", "/admin/tresorerie")).toBe(true);
  });

  it("does not mark the dashboard active on every administration route", () => {
    expect(isNavigationItemActive("/admin/dons", "/admin")).toBe(false);
  });

  it("does not confuse sibling route prefixes", () => {
    expect(isNavigationItemActive("/admin/donateurs-archives", "/admin/donateurs")).toBe(false);
  });
});
