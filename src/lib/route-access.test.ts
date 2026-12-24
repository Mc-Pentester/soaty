import { describe, expect, it } from "vitest";
import { isAdminWorkspaceRole, isPlatformRole } from "./route-access";

describe("route access role gates", () => {
  it("allows operational administrators and staff into the admin workspace", () => {
    for (const role of [
      "ADMIN", "TREASURER", "COLLECTOR", "PROJECT_MANAGER", "PROGRAM_MANAGER",
      "EXPENSE_MANAGER", "FINANCE_APPROVER", "ACCOUNTANT", "BENEFICIARY_MANAGER",
      "IMPACT_OFFICER", "COMMUNICATIONS_MANAGER", "VOLUNTEER_COORDINATOR", "AUDITOR",
    ]) {
      expect(isAdminWorkspaceRole(role)).toBe(true);
    }
  });

  it("rejects members, platform superadmins, unknown roles and empty values from the admin workspace", () => {
    for (const role of ["MEMBER", "SUPERADMIN", "UNKNOWN", "", null, undefined, 1]) {
      expect(isAdminWorkspaceRole(role)).toBe(false);
    }
  });

  it("reserves platform routes exclusively for SUPERADMIN", () => {
    expect(isPlatformRole("SUPERADMIN")).toBe(true);
    for (const role of ["ADMIN", "MEMBER", "TREASURER", "UNKNOWN", "", null, undefined]) {
      expect(isPlatformRole(role)).toBe(false);
    }
  });
});
