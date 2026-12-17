import { describe, expect, it } from "vitest";
import { ADMIN_MODULES, getAdminDashboardSections, getAdminModulesForRole } from "./admin-workspace";

describe("role-aware administration workspace", () => {
  it("keeps module routes unique and assigns every module a permission", () => {
    const hrefs = ADMIN_MODULES.map((module) => module.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(ADMIN_MODULES.every((module) => module.permission.length > 0)).toBe(true);
  });

  it("shows collectors field-work modules without exposing finance or team administration", () => {
    const hrefs = getAdminModulesForRole("COLLECTOR").map((module) => module.href);
    expect(hrefs).toContain("/admin/donateurs");
    expect(hrefs).toContain("/admin/beneficiaires");
    expect(hrefs).toContain("/admin/aides");
    expect(hrefs).not.toContain("/admin/tresorerie");
    expect(hrefs).not.toContain("/admin/utilisateurs");
    expect(hrefs).not.toContain("/admin/rapports");
  });

  it("shows project managers program and project modules without donor or treasury access", () => {
    const hrefs = getAdminModulesForRole("PROJECT_MANAGER").map((module) => module.href);
    expect(hrefs).toContain("/admin/programmes-humanitaires");
    expect(hrefs).toContain("/admin/impact");
    expect(hrefs).toContain("/admin/budgets");
    expect(hrefs).not.toContain("/admin/donateurs");
    expect(hrefs).not.toContain("/admin/tresorerie");
    expect(hrefs).not.toContain("/admin/utilisateurs");
  });

  it("shows treasury operations to treasurers but not user administration", () => {
    const hrefs = getAdminModulesForRole("TREASURER").map((module) => module.href);
    expect(hrefs).toContain("/admin/tresorerie");
    expect(hrefs).toContain("/admin/tresorerie/controles-physiques");
    expect(hrefs).not.toContain("/admin/approbation-depenses");
    expect(hrefs).toContain("/admin/rapports");
    expect(hrefs).not.toContain("/admin/utilisateurs");
    expect(hrefs).not.toContain("/admin/beneficiaires");
  });


  it("shows expense approval to finance approvers without treasury payment access", () => {
    const hrefs = getAdminModulesForRole("FINANCE_APPROVER").map((module) => module.href);
    expect(hrefs).toContain("/admin/approbation-depenses");
    expect(hrefs).toContain("/admin/depenses");
    expect(hrefs).not.toContain("/admin/tresorerie");
    expect(hrefs).not.toContain("/admin/tresorerie/affectations");
    expect(hrefs).not.toContain("/admin/utilisateurs");
  });

  it("groups only accessible destinations and omits the dashboard self-link", () => {
    const sections = getAdminDashboardSections("COLLECTOR");
    const flattened = sections.flatMap((section) => section.modules.map((module) => module.href));
    expect(flattened).not.toContain("/admin");
    expect(flattened).not.toContain("/admin/tresorerie");
    expect(sections.every((section) => section.modules.length > 0)).toBe(true);
  });

  it("gives administrators all catalog destinations", () => {
    expect(getAdminModulesForRole("ADMIN")).toHaveLength(ADMIN_MODULES.length);
  });
});
