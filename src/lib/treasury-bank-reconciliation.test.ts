import { describe, expect, it } from "vitest";
import { calculateBankStatementClosingBalance, isBankStatementBalanced } from "./treasury-bank-reconciliation";

describe("bank statement reconciliation arithmetic", () => {
  it("calculates credits and debits without floating point", () => {
    expect(calculateBankStatementClosingBalance(100_000n, [
      { direction: "CREDIT", amountMinor: 12_345n },
      { direction: "DEBIT", amountMinor: 2_500n },
    ])).toBe(109_845n);
  });

  it("requires every statement line to be matched before closing", () => {
    expect(isBankStatementBalanced(10_000n, 11_000n, [
      { direction: "CREDIT", amountMinor: 1_000n, matchedEntryId: null },
    ])).toBe(false);
  });

  it("accepts a fully matched statement only when closing balance agrees", () => {
    const lines = [
      { direction: "CREDIT" as const, amountMinor: 2_000n, matchedEntryId: "entry-1" },
      { direction: "DEBIT" as const, amountMinor: 500n, matchedEntryId: "entry-2" },
    ];
    expect(isBankStatementBalanced(10_000n, 11_500n, lines)).toBe(true);
    expect(isBankStatementBalanced(10_000n, 11_400n, lines)).toBe(false);
  });
});
