import { describe, expect, it } from "vitest";
import { getAdminModuleDescription, getAdminModuleLabel, getAdminWorkspaceCopy } from "./admin-workspace-language";

describe("administration workspace translations", () => {
  it.each([
    ["fr", "Déconnexion", "Ouvrir l’espace"],
    ["ht", "Dekonekte", "Louvri espas la"],
    ["en", "Sign out", "Open workspace"],
  ] as const)("provides dashboard and navigation copy in %s", (language, signOut, openSpace) => {
    const copy = getAdminWorkspaceCopy(language);
    expect(copy.signOut).toBe(signOut);
    expect(copy.openSpace).toBe(openSpace);
    expect(copy.navigation.length).toBeGreaterThan(0);
    expect(copy.dashboardIntro.length).toBeGreaterThan(0);
    expect(copy.groups.Finances.length).toBeGreaterThan(0);
  });

  it("translates physical treasury controls in Haitian Creole and English", () => {
    expect(getAdminModuleLabel("/admin/tresorerie/controles-physiques", "ht", "Contrôles physiques")).toBe("Kontwòl fizik");
    expect(getAdminModuleLabel("/admin/tresorerie/controles-physiques", "en", "Contrôles physiques")).toBe("Physical cash checks");
    expect(getAdminModuleDescription("/admin/tresorerie/controles-physiques", "ht", "fallback")).toContain("kontaj");
    expect(getAdminModuleDescription("/admin/tresorerie/controles-physiques", "en", "fallback")).toContain("cash counts");
  });

  it("falls back to the French label and description when a translation is unavailable", () => {
    expect(getAdminModuleLabel("/admin/tresorerie", "fr", "Trésorerie")).toBe("Trésorerie");
    expect(getAdminModuleDescription("/admin/tresorerie", "fr", "Description")).toBe("Description");
  });
});
