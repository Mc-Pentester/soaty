import { describe, expect, it } from "vitest";
import { hasPermission } from "./permissions";

describe("role permissions", () => {
  it("grants administrators the complete permission set", () => {
    expect(hasPermission("ADMIN", "users:manage")).toBe(true);
    expect(hasPermission("ADMIN", "audit:read")).toBe(true);
    expect(hasPermission("ADMIN", "donations:validate")).toBe(true);
    expect(hasPermission("ADMIN", "campaigns:read")).toBe(true);
  });

  it("prevents collectors from validating donations or managing expenses", () => {
    expect(hasPermission("COLLECTOR", "donations:create")).toBe(true);
    expect(hasPermission("COLLECTOR", "campaigns:read")).toBe(true);
    expect(hasPermission("COLLECTOR", "campaigns:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "donations:validate")).toBe(false);
    expect(hasPermission("COLLECTOR", "expenses:manage")).toBe(false);
    expect(hasPermission("COLLECTOR", "treasury:read")).toBe(false);
  });

  it("limits project managers to project operations", () => {
    expect(hasPermission("PROJECT_MANAGER", "campaigns:manage")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "campaigns:read")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "expenses:create")).toBe(true);
    expect(hasPermission("PROJECT_MANAGER", "users:manage")).toBe(false);
    expect(hasPermission("PROJECT_MANAGER", "donations:validate")).toBe(false);
  });

  it("allows treasurers to validate and reconcile without managing users", () => {
    expect(hasPermission("TREASURER", "donations:validate")).toBe(true);
    expect(hasPermission("TREASURER", "campaigns:read")).toBe(true);
    expect(hasPermission("TREASURER", "treasury:read")).toBe(true);
    expect(hasPermission("TREASURER", "users:manage")).toBe(false);
    expect(hasPermission("TREASURER", "campaigns:manage")).toBe(false);
  });
});
