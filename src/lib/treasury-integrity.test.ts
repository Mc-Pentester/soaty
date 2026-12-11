import { describe, expect, it } from "vitest";
import { inspectTreasuryIntegrity } from "./treasury-integrity";

const base = {
  accounts: [{ id: "cash", name: "Caisse", currency: "HTG", openingBalanceMinor: 10_000n, active: true }],
  adjustments: [],
  transfers: [],
  allocations: [],
  expensePayments: [],
  cashCounts: [],
  bankStatements: [],
};

describe("treasury integrity inspection", () => {
  it("returns a healthy read-only report for a consistent ledger", () => {
    const report = inspectTreasuryIntegrity(base);
    expect(report.summary).toEqual({ critical: 0, warnings: 0, healthy: true });
    expect(report.readOnly).toBe(true);
  });

  it("detects negative balances after outgoing transfers and expenses", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      expensePayments: [{ id: "pay-1", expenseId: "expense-1", accountId: "cash", amountMinor: 12_000n, accountCurrency: "HTG", expenseAmountMinor: 12_000n, expenseCurrency: "HTG", approvalStatus: "APPROVED" }],
    });
    expect(report.findings.map(row => row.code)).toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("detects cross-currency and self transfers", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      accounts: [...base.accounts, { id: "usd", name: "USD", currency: "USD", openingBalanceMinor: 0n, active: true }],
      transfers: [
        { id: "cross", fromAccountId: "cash", toAccountId: "usd", amountMinor: 100n },
        { id: "self", fromAccountId: "cash", toAccountId: "cash", amountMinor: 100n },
      ],
    });
    expect(report.findings.filter(row => row.code === "INVALID_TRANSFER")).toHaveLength(2);
  });

  it("detects over-allocation and allocation of an unvalidated donation", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      allocations: [
        { id: "a1", donationId: "d1", accountId: "cash", amountMinor: 7_000n, accountCurrency: "HTG", donationAmountMinor: 10_000n, donationCurrency: "HTG", donationStatus: "VALIDATED" },
        { id: "a2", donationId: "d1", accountId: "cash", amountMinor: 4_000n, accountCurrency: "HTG", donationAmountMinor: 10_000n, donationCurrency: "HTG", donationStatus: "PENDING" },
      ],
    });
    expect(report.findings.map(row => row.code)).toContain("DONATION_OVERALLOCATED");
    expect(report.findings.map(row => row.code)).toContain("INVALID_DONATION_ALLOCATION");
  });

  it("detects unapproved or overpaid expenses", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      expensePayments: [
        { id: "p1", expenseId: "e1", accountId: "cash", amountMinor: 6_000n, accountCurrency: "HTG", expenseAmountMinor: 10_000n, expenseCurrency: "HTG", approvalStatus: "PENDING" },
        { id: "p2", expenseId: "e1", accountId: "cash", amountMinor: 5_000n, accountCurrency: "HTG", expenseAmountMinor: 10_000n, expenseCurrency: "HTG", approvalStatus: "APPROVED" },
      ],
    });
    expect(report.findings.map(row => row.code)).toContain("INVALID_EXPENSE_PAYMENT");
    expect(report.findings.map(row => row.code)).toContain("EXPENSE_OVERPAID");
  });

  it("accepts a correctly linked adjustment recorded at or after the count", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      cashCounts: [{
        id: "count-valid", accountId: "cash", expectedBalanceMinor: 5_000n, countedBalanceMinor: 7_000n, differenceMinor: 2_000n,
        countedAt: new Date("2026-12-10T10:00:00Z"),
        resolution: { status: "ADJUSTMENT_RECORDED", adjustment: { accountId: "cash", direction: "INCREASE", amountMinor: 2_000n, occurredAt: new Date("2026-12-10T11:00:00Z") } },
      }],
    });
    expect(report.findings.map(row => row.code)).not.toContain("CASH_COUNT_ADJUSTMENT_MISMATCH");
  });

  it("detects an adjustment dated before its cash count", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      cashCounts: [{
        id: "count-early", accountId: "cash", expectedBalanceMinor: 5_000n, countedBalanceMinor: 7_000n, differenceMinor: 2_000n,
        countedAt: new Date("2026-12-10T11:00:00Z"),
        resolution: { status: "ADJUSTMENT_RECORDED", adjustment: { accountId: "cash", direction: "INCREASE", amountMinor: 2_000n, occurredAt: new Date("2026-12-10T10:00:00Z") } },
      }],
    });
    expect(report.findings.map(row => row.code)).toContain("CASH_COUNT_ADJUSTMENT_MISMATCH");
  });

  it("detects cash count arithmetic and linked adjustment inconsistencies", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      cashCounts: [{
        id: "count-1", accountId: "cash", expectedBalanceMinor: 5_000n, countedBalanceMinor: 7_000n, differenceMinor: 1_000n,
        countedAt: new Date("2026-12-10T10:00:00Z"),
        resolution: { status: "ADJUSTMENT_RECORDED", adjustment: { accountId: "cash", direction: "DECREASE", amountMinor: 2_000n, occurredAt: new Date("2026-12-10T09:00:00Z") } },
      }],
    });
    expect(report.findings.map(row => row.code)).toContain("CASH_COUNT_DIFFERENCE_MISMATCH");
    expect(report.findings.map(row => row.code)).toContain("CASH_COUNT_ADJUSTMENT_MISMATCH");
  });

  it("detects reconciled bank statements with unmatched lines or wrong closing balances", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      bankStatements: [{
        id: "bank-1", status: "RECONCILED", openingBalanceMinor: 1_000n, closingBalanceMinor: 1_500n,
        lines: [{ direction: "CREDIT", amountMinor: 700n, matchedEntryId: null }],
      }],
    });
    expect(report.findings.map(row => row.code)).toContain("RECONCILED_STATEMENT_HAS_UNMATCHED_LINES");
    expect(report.findings.map(row => row.code)).toContain("BANK_STATEMENT_BALANCE_MISMATCH");
  });
});
