import { describe, expect, it } from "vitest";
import { isBudgetLimitExceeded } from "./budget-control";

describe("budget approval limit", () => {
  it("allows an expense exactly equal to the remaining budget", () => {
    expect(isBudgetLimitExceeded(10_000n, 7_500n, 2_500n)).toBe(false);
  });

  it("blocks an expense that exceeds the remaining budget by one centime", () => {
    expect(isBudgetLimitExceeded(10_000n, 7_500n, 2_501n)).toBe(true);
  });

  it("includes pending requests in the committed amount", () => {
    expect(isBudgetLimitExceeded(10_000n, 8_000n, 2_001n)).toBe(true);
  });

  it("allows a request when there is still sufficient available budget", () => {
    expect(isBudgetLimitExceeded(10_000n, 4_000n, 5_000n)).toBe(false);
  });

  it("rejects invalid budget amounts", () => {
    expect(() => isBudgetLimitExceeded(0n, 0n, 1n)).toThrow("INVALID_BUDGET_AMOUNT");
    expect(() => isBudgetLimitExceeded(10n, -1n, 1n)).toThrow("INVALID_BUDGET_AMOUNT");
    expect(() => isBudgetLimitExceeded(10n, 0n, 0n)).toThrow("INVALID_BUDGET_AMOUNT");
  });
});
