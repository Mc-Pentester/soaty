import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions";

describe("role permissions", () => {
  it("keeps platform superadmins out of ordinary operational permissions", () => {
    for (const permission of ["users:manage", "campaigns:manage", "treasury:manage", "audit:read"] as const) {
      expect(hasPermission("SUPERADMIN", permission)).toBe(false);
    }
  });

  it("grants administrators the complete permission set", () => {
    expect(hasPermission("ADMIN", "users:manage")).toBe(true);
    expect(hasPermission("ADMIN", "expenses:approve")).toBe(true);
    expect(hasPermission("ADMIN", "treasury:manage")).toBe(true);
    expect(hasPermission("ADMIN", "audit:read")).toBe(true);
    expect(hasPermission("ADMIN", "sponsorships:read")).toBe(true);
    expect(hasPermission("ADMIN", "sponsorships:manage")).toBe(true);
    expect(hasPermission("ADMIN", "donations:validate")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:read")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:submit")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:approve")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:publish")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:suspend")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:archive")).toBe(true);
    expect(hasPermission("ADMIN", "donors:create")).toBe(true);
    expect(hasPermission("ADMIN", "donors:read")).toBe(true);
    expect(hasPermission("ADMIN", "donors:manage")).toBe(true);
    expect(hasPermission("ADMIN", "beneficiaries:manage")).toBe(true);
    expect(hasPermission("ADMIN", "programs:manage")).toBe(true);
    expect(hasPermission("ADMIN", "assistance:manage")).toBe(true);
    expect(hasPermission("ADMIN", "impact:manage")).toBe(true);
  });

  it("allows collectors to create and read donor records for field follow-up", () => {
    expect(hasPermission("COLLECTOR", "donations:create")).toBe(true);
    expect(hasPermission("COLLECTOR", "campaigns:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "donors:create")).toBe(true);
    expect(hasPermission("COLLECTOR", "donors:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "donors:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "campaigns:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "donations:validate")).toBe(false);
    expect(hasPermission("COLLECTOR", "expenses:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "treasury:read")).toBe(false);
    expect(hasPermission("COLLECTOR", "treasury:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "beneficiaries:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "beneficiaries:manage")).toBe(true);
    expect(hasPermission("COLLECTOR", "programs:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "programs:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "assistance:manage")).toBe(true);
    expect(hasPermission("COLLECTOR", "impact:read")).toBe(false);
  });

  it("keeps project managers out of donor contact records while preserving project access", () => {
    expect(hasPermission("PROJECT_MANAGER", "campaigns:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "campaigns:read")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "campaigns:submit")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "campaigns:approve")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "campaigns:publish")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "expenses:create")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "expenses:approve")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donors:read")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donors:create")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donors:manage")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "users:manage")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donations:read")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "donations:validate")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "beneficiaries:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "programs:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "assistance:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "impact:manage")).toBe(true);
  });

  it("allows treasurers to reconcile donations and read donor records", () => {
    expect(hasPermission("TREASURER", "donations:validate")).toBe(true);
    expect(hasPermission("TREASURER", "expenses:approve")).toBe(false);
    expect(hasPermission("TREASURER", "expenses:create")).toBe(false);
    expect(hasPermission("TREASURER", "expenses:manage")).toBe(false);
    expect(hasPermission("TREASURER", "campaigns:read")).toBe(true);
    expect(hasPermission("TREASURER", "campaigns:approve")).toBe(true);
    expect(hasPermission("TREASURER", "campaigns:publish")).toBe(false);
    expect(hasPermission("TREASURER", "campaigns:submit")).toBe(false);
    expect(hasPermission("TREASURER", "treasury:read")).toBe(true);
    expect(hasPermission("TREASURER", "treasury:manage")).toBe(true);
    expect(hasPermission("TREASURER", "donors:read")).toBe(true);
    expect(hasPermission("TREASURER", "donors:manage")).toBe(false);
    expect(hasPermission("TREASURER", "users:manage")).toBe(false);
    expect(hasPermission("TREASURER", "campaigns:manage")).toBe(false);
    expect(hasPermission("TREASURER", "sponsorships:read")).toBe(false);
    expect(hasPermission("TREASURER", "sponsorships:manage")).toBe(false);
    expect(hasPermission("TREASURER", "beneficiaries:read")).toBe(false);
    expect(hasPermission("TREASURER", "beneficiaries:manage")).toBe(false);
    expect(hasPermission("TREASURER", "programs:read")).toBe(true);
    expect(hasPermission("TREASURER", "assistance:read")).toBe(true);
    expect(hasPermission("TREASURER", "assistance:manage")).toBe(false);
    expect(hasPermission("TREASURER", "impact:read")).toBe(false);
  });
});

describe("donation permission boundaries", () => {
  it("allows collectors to record and read but never validate donations", () => {
    expect(hasPermission("COLLECTOR", "donations:create")).toBe(true);
    expect(hasPermission("COLLECTOR", "donations:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "donations:validate")).toBe(false);
  });
  it("allows treasurers to read and validate but not create field donations", () => {
    expect(hasPermission("TREASURER", "donations:read")).toBe(true);
    expect(hasPermission("TREASURER", "donations:validate")).toBe(true);
    expect(hasPermission("TREASURER", "donations:create")).toBe(false);
  });
  it("allows administrators to perform all donation operations", () => {
    for (const permission of ["donations:create", "donations:read", "donations:validate"] as const) {
      expect(hasPermission("ADMIN", permission)).toBe(true);
    }
  });
  it("keeps project managers read-only for donations", () => {
    expect(hasPermission("PROJECT_MANAGER", "donations:read")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "donations:create")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donations:validate")).toBe(false);
  });
});

describe("partner document permission boundaries", () => {
  it("limits document management to administrators and the two programme/project leads", () => {
    expect(hasPermission("ADMIN", "partner-documents:manage")).toBe(true);
    expect(hasPermission("PROGRAM_MANAGER", "partner-documents:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "partner-documents:manage")).toBe(true);
    expect(hasPermission("PARTNER", "partner-documents:manage")).toBe(false);
    expect(hasPermission("TREASURER", "partner-documents:manage")).toBe(false);
    expect(hasPermission("MEMBER", "partner-documents:manage")).toBe(false);
  });
});

describe("public member permission boundaries", () => {
  it("does not grant partner accounts internal staff permissions", () => {
    for (const permission of ["users:manage", "campaigns:read", "treasury:read", "reports:read", "partner-documents:manage", "partners:manage"] as const) expect(hasPermission("PARTNER", permission)).toBe(false);
  });

  it("does not grant public donor accounts any internal staff permissions", () => {
    for (const permission of [
      "users:manage", "campaigns:manage", "campaigns:read", "campaigns:approve", "expenses:approve",
      "campaigns:publish", "donors:read", "donations:create", "donations:read",
      "donations:validate", "expenses:manage", "treasury:read", "reports:read", "audit:read",
      "beneficiaries:read", "beneficiaries:manage", "programs:read", "programs:manage",
      "assistance:read", "assistance:manage", "impact:read", "impact:manage",
    ] as const) {
      expect(hasPermission("MEMBER", permission)).toBe(false);
    }
  });
});

describe("organization-wide financial report access", () => {
  it("restricts consolidated financial data to administrators and treasurers", () => {
    expect(hasPermission("ADMIN", "treasury:read")).toBe(true);
    expect(hasPermission("TREASURER", "treasury:read")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "treasury:read")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "treasury:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "treasury:read")).toBe(false);
    expect(hasPermission("MEMBER", "treasury:read")).toBe(false);
    expect(hasPermission("MEMBER", "treasury:manage")).toBe(false);
  });
});


describe("optional specialist staff roles", () => {
  it("separates expense preparation, approval and treasury payment", () => {
    expect(hasPermission("EXPENSE_MANAGER", "expenses:create")).toBe(true);
    expect(hasPermission("EXPENSE_MANAGER", "expenses:manage")).toBe(true);
    expect(hasPermission("EXPENSE_MANAGER", "expenses:approve")).toBe(false);
    expect(hasPermission("EXPENSE_MANAGER", "treasury:manage")).toBe(false);
    expect(hasPermission("FINANCE_APPROVER", "expenses:approve")).toBe(true);
    expect(hasPermission("FINANCE_APPROVER", "expenses:create")).toBe(false);
    expect(hasPermission("FINANCE_APPROVER", "treasury:manage")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "treasury:read")).toBe(true);
    expect(hasPermission("ACCOUNTANT", "treasury:manage")).toBe(false);
  });

  it("limits program, beneficiary and impact specialists to their domains", () => {
    expect(hasPermission("PROGRAM_MANAGER", "programs:manage")).toBe(true);
    expect(hasPermission("PROGRAM_MANAGER", "treasury:read")).toBe(false);
    expect(hasPermission("BENEFICIARY_MANAGER", "beneficiaries:manage")).toBe(true);
    expect(hasPermission("BENEFICIARY_MANAGER", "donors:read")).toBe(false);
    expect(hasPermission("IMPACT_OFFICER", "impact:manage")).toBe(true);
    expect(hasPermission("IMPACT_OFFICER", "expenses:read")).toBe(false);
  });

  it("keeps communications and volunteer coordination away from private financial data", () => {
    expect(hasPermission("COMMUNICATIONS_MANAGER", "campaigns:manage")).toBe(true);
    expect(hasPermission("COMMUNICATIONS_MANAGER", "donors:read")).toBe(false);
    expect(hasPermission("COMMUNICATIONS_MANAGER", "treasury:read")).toBe(false);
    expect(hasPermission("VOLUNTEER_COORDINATOR", "programs:read")).toBe(true);
    expect(hasPermission("VOLUNTEER_COORDINATOR", "beneficiaries:read")).toBe(true);
    expect(hasPermission("VOLUNTEER_COORDINATOR", "treasury:read")).toBe(false);
  });

  it("makes auditors read-only across operational and financial records", () => {
    for (const permission of [
      "campaigns:read", "donors:read", "donations:read", "expenses:read", "budgets:read",
      "treasury:read", "reports:read", "audit:read", "beneficiaries:read", "programs:read",
      "assistance:read", "impact:read",
    ] as const) expect(hasPermission("AUDITOR", permission)).toBe(true);
    for (const permission of [
      "users:manage", "campaigns:manage", "donations:validate", "expenses:create",
      "expenses:manage", "expenses:approve", "treasury:manage", "beneficiaries:manage",
      "programs:manage", "assistance:manage", "impact:manage",
    ] as const) expect(hasPermission("AUDITOR", permission)).toBe(false);
  });
});
