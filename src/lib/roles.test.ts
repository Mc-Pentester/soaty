import { describe, expect, it } from "vitest";
import { ADMIN_ACCESS_ROLES, ROLE_CATALOG, STAFF_ROLES, isStaffRole } from "./roles";

describe("operational role catalog and workspace access", () => {
  it("includes every specialist staff role in the operational workspace allowlist", () => {
    expect(ADMIN_ACCESS_ROLES).toEqual(["ADMIN", ...STAFF_ROLES]);
    for (const role of ROLE_CATALOG) {
      expect(ADMIN_ACCESS_ROLES).toContain(role.value);
      expect(isStaffRole(role.value)).toBe(true);
    }
  });

  it("keeps platform superadmins and public members outside the staff workspace", () => {
    expect(ADMIN_ACCESS_ROLES).not.toContain("SUPERADMIN");
    expect(ADMIN_ACCESS_ROLES).not.toContain("MEMBER");
    expect(ADMIN_ACCESS_ROLES).not.toContain("PARTNER");
    expect(isStaffRole("SUPERADMIN")).toBe(false);
    expect(isStaffRole("MEMBER")).toBe(false);
    expect(isStaffRole("PARTNER")).toBe(false);
  });
});
