import { describe, expect, it } from "vitest";
import { PARTNER_DOCUMENT_MANAGER_ROLES, PARTNER_STAFF_ROLES } from "./partner-access";

describe("partner space role boundaries", () => {
  it("grants access only to invited partners and the three designated internal roles", () => {
    expect(PARTNER_STAFF_ROLES).toEqual(["ADMIN", "PROGRAM_MANAGER", "PROJECT_MANAGER"]);
    expect(PARTNER_DOCUMENT_MANAGER_ROLES).toEqual(PARTNER_STAFF_ROLES);
    expect(PARTNER_STAFF_ROLES).not.toContain("TREASURER");
    expect(PARTNER_STAFF_ROLES).not.toContain("MEMBER");
  });
});
