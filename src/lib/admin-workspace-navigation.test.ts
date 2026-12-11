import { describe, expect, it } from "vitest";
import { getContextualWorkspaceLinks, withUiLanguage, type WorkspaceNavigationItem } from "./admin-workspace-navigation";

const items: WorkspaceNavigationItem[] = [
  { href: "/admin", label: "Overview", group: "Pilotage" },
  { href: "/admin/dons", label: "Donations", group: "Collecte" },
  { href: "/admin/donateurs", label: "Donors", group: "Collecte" },
  { href: "/admin/intentions", label: "Requests", group: "Collecte" },
  { href: "/admin/tresorerie", label: "Treasury", group: "Finances" },
  { href: "/admin/depenses", label: "Expenses", group: "Finances" },
];

describe("administration workspace navigation", () => {
  it("preserves page filters and replaces the selected language", () => {
    expect(withUiLanguage("/admin/dons", "ht", "page=3&status=VALIDATED&lang=en"))
      .toBe("/admin/dons?page=3&status=VALIDATED&lang=ht");
  });

  it("adds language when no query exists", () => {
    expect(withUiLanguage("/admin", "en")).toBe("/admin?lang=en");
  });

  it("offers only related team tasks for the current workspace", () => {
    expect(getContextualWorkspaceLinks("/admin/dons", items).map((item) => item.href))
      .toEqual(["/admin/donateurs", "/admin/intentions"]);
    expect(getContextualWorkspaceLinks("/admin/tresorerie/controles-physiques", items).map((item) => item.href))
      .toEqual(["/admin/depenses"]);
  });

  it("falls back to a short permitted workspace list on unknown nested routes", () => {
    expect(getContextualWorkspaceLinks("/admin/route-non-cataloguee", items).map((item) => item.href))
      .toEqual(["/admin/dons", "/admin/donateurs", "/admin/intentions"]);
  });
});
