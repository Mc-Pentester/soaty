import { describe, expect, it } from "vitest";
import { inspectTreasuryIntegrity } from "./treasury-integrity";

const base = {
  accounts: [{ id: "cash", name: "Caisse", currency: "HTG", openingBalanceMinor: 10_000n, active: true }],
  adjustments: [], transfers: [], allocations: [], expensePayments: [], cashCounts: [], bankStatements: [],
};

describe("treasury integrity inspection", () => {
  it("returns a healthy read-only report for a consistent ledger", () => {
    const report = inspectTreasuryIntegrity(base);
    expect(report.summary).toEqual({ critical: 0, warnings: 0, healthy: true });
    expect(report.readOnly).toBe(true);
  });

  it("excludes invalid adjustments and transfers from recalculated balances", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      adjustments: [{ id: "bad-adjustment", accountId: "cash", direction: "UNKNOWN", amountMinor: 90_000n }],
      transfers: [{ id: "bad-transfer", fromAccountId: "cash", toAccountId: "missing", amountMinor: 90_000n }],
    });
    expect(report.findings.map(row => row.code)).toContain("INVALID_ADJUSTMENT");
    expect(report.findings.map(row => row.code)).toContain("INVALID_TRANSFER");
    expect(report.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("detects negative balances after valid outgoing expenses", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      expensePayments: [{ id: "pay-1", expenseId: "expense-1", accountId: "cash", amountMinor: 12_000n, accountCurrency: "HTG", expenseAmountMinor: 12_000n, expenseCurrency: "HTG", approvalStatus: "APPROVED" }],
    });
    expect(report.findings.map(row => row.code)).toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("excludes unvalidated donation allocations from balances and totals", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      allocations: [{ id: "a1", donationId: "d1", accountId: "cash", amountMinor: 90_000n, accountCurrency: "HTG", donationAmountMinor: 10_000n, donationCurrency: "HTG", donationStatus: "PENDING" }],
    });
    expect(report.findings.map(row => row.code)).toContain("INVALID_DONATION_ALLOCATION");
    expect(report.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");
    expect(report.findings.map(row => row.code)).not.toContain("DONATION_OVERALLOCATED");
  });

  it("excludes every allocation for an overallocated donation", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      allocations: [
        { id: "a1", donationId: "d1", accountId: "cash", amountMinor: 7_000n, accountCurrency: "HTG", donationAmountMinor: 10_000n, donationCurrency: "HTG", donationStatus: "VALIDATED" },
        { id: "a2", donationId: "d1", accountId: "cash", amountMinor: 4_000n, accountCurrency: "HTG", donationAmountMinor: 10_000n, donationCurrency: "HTG", donationStatus: "VALIDATED" },
      ],
    });
    expect(report.findings.map(row => row.code)).toContain("DONATION_OVERALLOCATED");
    expect(report.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("excludes unapproved payments and every payment for an overpaid expense", () => {
    const invalid = inspectTreasuryIntegrity({
      ...base,
      expensePayments: [{ id: "p1", expenseId: "e1", accountId: "cash", amountMinor: 90_000n, accountCurrency: "HTG", expenseAmountMinor: 10_000n, expenseCurrency: "HTG", approvalStatus: "PENDING" }],
    });
    expect(invalid.findings.map(row => row.code)).toContain("INVALID_EXPENSE_PAYMENT");
    expect(invalid.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");

    const overpaid = inspectTreasuryIntegrity({
      ...base,
      expensePayments: [
        { id: "p1", expenseId: "e1", accountId: "cash", amountMinor: 6_000n, accountCurrency: "HTG", expenseAmountMinor: 10_000n, expenseCurrency: "HTG", approvalStatus: "APPROVED" },
        { id: "p2", expenseId: "e1", accountId: "cash", amountMinor: 5_000n, accountCurrency: "HTG", expenseAmountMinor: 10_000n, expenseCurrency: "HTG", approvalStatus: "APPROVED" },
      ],
    });
    expect(overpaid.findings.map(row => row.code)).toContain("EXPENSE_OVERPAID");
    expect(overpaid.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("validates complete bank match metadata on reconciled statements", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      bankStatements: [{
        id: "bank-1", status: "RECONCILED", openingBalanceMinor: 1_000n, closingBalanceMinor: 1_500n,
        lines: [{ direction: "CREDIT", amountMinor: 500n, matchedEntryId: "entry-1", matchedType: null, matchedAt: new Date(), matchedById: "user-1" }],
      }],
    });
    expect(report.findings.map(row => row.code)).toContain("INCOMPLETE_BANK_LINE_MATCH_METADATA");
    expect(report.findings.map(row => row.code)).toContain("RECONCILED_STATEMENT_HAS_UNMATCHED_LINES");
  });

  it("detects invalid bank line amounts and excludes them from closing balance calculation", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      bankStatements: [{
        id: "bank-2", status: "RECONCILED", openingBalanceMinor: 1_000n, closingBalanceMinor: 1_000n,
        lines: [{ direction: "CREDIT", amountMinor: -500n, matchedEntryId: "entry-2", matchedType: "ADJUSTMENT", matchedAt: new Date(), matchedById: "user-1" }],
      }],
    });
    expect(report.findings.map(row => row.code)).toContain("INVALID_BANK_STATEMENT_LINE");
    expect(report.findings.map(row => row.code)).not.toContain("BANK_STATEMENT_BALANCE_MISMATCH");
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

  it("rejects cross-currency and self transfers without applying either to balances", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      accounts: [...base.accounts, { id: "usd", name: "USD", currency: "USD", openingBalanceMinor: 0n, active: true }],
      transfers: [
        { id: "cross-currency", fromAccountId: "cash", toAccountId: "usd", amountMinor: 500n },
        { id: "self-transfer", fromAccountId: "cash", toAccountId: "cash", amountMinor: 500n },
      ],
    });

    expect(report.findings.filter(row => row.code === "INVALID_TRANSFER")).toHaveLength(2);
    expect(report.findings.map(row => row.code)).not.toContain("NEGATIVE_TREASURY_BALANCE");
  });

  it("accepts a correctly linked adjustment recorded after its cash count", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      cashCounts: [{
        id: "count-valid",
        accountId: "cash",
        expectedBalanceMinor: 5_000n,
        countedBalanceMinor: 7_000n,
        differenceMinor: 2_000n,
        countedAt: new Date("2026-12-10T10:00:00.000Z"),
        resolution: {
          status: "ADJUSTMENT_RECORDED",
          adjustment: {
            accountId: "cash",
            direction: "INCREASE",
            amountMinor: 2_000n,
            occurredAt: new Date("2026-12-10T11:00:00.000Z"),
          },
        },
      }],
    });

    expect(report.findings.map(row => row.code)).not.toContain("CASH_COUNT_ADJUSTMENT_MISMATCH");
  });

  it("detects a closing balance mismatch when all reconciled bank lines are fully matched", () => {
    const report = inspectTreasuryIntegrity({
      ...base,
      bankStatements: [{
        id: "bank-balanced-metadata",
        status: "RECONCILED",
        openingBalanceMinor: 1_000n,
        closingBalanceMinor: 1_600n,
        lines: [{
          direction: "CREDIT",
          amountMinor: 700n,
          matchedType: "ADJUSTMENT",
          matchedEntryId: "adjustment-1",
          matchedAt: new Date("2026-12-10T12:00:00.000Z"),
          matchedById: "user-1",
        }],
      }],
    });

    expect(report.findings.map(row => row.code)).not.toContain("INCOMPLETE_BANK_LINE_MATCH_METADATA");
    expect(report.findings.map(row => row.code)).not.toContain("RECONCILED_STATEMENT_HAS_UNMATCHED_LINES");
    expect(report.findings.map(row => row.code)).toContain("BANK_STATEMENT_BALANCE_MISMATCH");
  });

});
