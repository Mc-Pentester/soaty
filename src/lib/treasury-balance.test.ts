import { describe, expect, it, vi } from "vitest";
import { calculateTreasuryBalanceMinor, getTreasuryAccountBalanceAt } from "./treasury-balance";
import type { Prisma } from "@prisma/client";

describe("treasury balance", () => {
  it("subtracts outgoing transfers before allowing a decrease", () => {
    const balance = calculateTreasuryBalanceMinor({
      openingBalanceMinor: 10_000n,
      adjustmentIncreasesMinor: 0n,
      adjustmentDecreasesMinor: 0n,
      transfersIncomingMinor: 0n,
      transfersOutgoingMinor: 8_000n,
    });
    expect(balance).toBe(2_000n);
    expect(5_000n > balance).toBe(true);
  });

  it("includes incoming transfers and all adjustments", () => {
    expect(calculateTreasuryBalanceMinor({
      openingBalanceMinor: 10_000n,
      adjustmentIncreasesMinor: 2_500n,
      adjustmentDecreasesMinor: 500n,
      transfersIncomingMinor: 3_000n,
      transfersOutgoingMinor: 4_000n,
    })).toBe(11_000n);
  });

  it("adds allocated donations and subtracts paid expenses exactly once", () => {
    expect(calculateTreasuryBalanceMinor({
      openingBalanceMinor: 10_000n,
      adjustmentIncreasesMinor: 0n,
      adjustmentDecreasesMinor: 0n,
      transfersIncomingMinor: 0n,
      transfersOutgoingMinor: 0n,
      donationAllocationsMinor: 7_500n,
      expensePaymentsMinor: 2_250n,
    })).toBe(15_250n);
  });

  it("accounts for both transfer directions", () => {
    expect(calculateTreasuryBalanceMinor({
      openingBalanceMinor: 10_000n,
      adjustmentIncreasesMinor: 0n,
      adjustmentDecreasesMinor: 0n,
      transfersIncomingMinor: 1_000n,
      transfersOutgoingMinor: 9_000n,
    })).toBe(2_000n);
  });
});


describe("historical treasury balance inputs", () => {
  it("keeps currency movements in integer minor units and records signed variances", () => {
    const expected = calculateTreasuryBalanceMinor({
      openingBalanceMinor: 20_000n,
      adjustmentIncreasesMinor: 1_500n,
      adjustmentDecreasesMinor: 500n,
      transfersIncomingMinor: 2_000n,
      transfersOutgoingMinor: 3_000n,
      donationAllocationsMinor: 8_000n,
      expensePaymentsMinor: 4_000n,
    });
    expect(expected).toBe(24_000n);
    expect(22_500n - expected).toBe(-1_500n);
    expect(25_000n - expected).toBe(1_000n);
  });

  it("does not mix HTG and USD values when calculating separate account balances", () => {
    const htg = calculateTreasuryBalanceMinor({
      openingBalanceMinor: 10_000n, adjustmentIncreasesMinor: 0n, adjustmentDecreasesMinor: 0n,
      transfersIncomingMinor: 0n, transfersOutgoingMinor: 0n, donationAllocationsMinor: 2_500n,
    });
    const usd = calculateTreasuryBalanceMinor({
      openingBalanceMinor: 5_000n, adjustmentIncreasesMinor: 0n, adjustmentDecreasesMinor: 0n,
      transfersIncomingMinor: 0n, transfersOutgoingMinor: 0n, donationAllocationsMinor: 0n,
    });
    expect(htg).toBe(12_500n);
    expect(usd).toBe(5_000n);
  });
});


describe("historical treasury balance", () => {
  it("includes only movements posted on or before the physical count instant", async () => {
    const countedAt = new Date("2026-12-10T23:59:59.999Z");
    const tx = {
      treasuryAccount: { findUnique: vi.fn().mockResolvedValue({ openingBalanceMinor: 1_000n }) },
      treasuryAdjustment: { groupBy: vi.fn().mockResolvedValue([
        { direction: "INCREASE", _sum: { amountMinor: 100n } },
        { direction: "DECREASE", _sum: { amountMinor: 20n } },
      ]) },
      treasuryTransfer: { aggregate: vi.fn().mockImplementation(({ where }) => Promise.resolve({
        _sum: { amountMinor: where.toAccountId ? 300n : 100n },
      })) },
      treasuryDonationAllocation: { aggregate: vi.fn().mockResolvedValue({ _sum: { amountMinor: 500n } }) },
      treasuryExpensePayment: { aggregate: vi.fn().mockResolvedValue({ _sum: { amountMinor: 50n } }) },
    } as unknown as Prisma.TransactionClient;

    await expect(getTreasuryAccountBalanceAt(tx, "cash-1", countedAt)).resolves.toBe(1_730n);
    expect(tx.treasuryAdjustment.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      where: { accountId: "cash-1", occurredAt: { lte: countedAt } },
    }));
    expect(tx.treasuryTransfer.aggregate).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { toAccountId: "cash-1", occurredAt: { lte: countedAt } },
    }));
    expect(tx.treasuryDonationAllocation.aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: { accountId: "cash-1", allocatedAt: { lte: countedAt } },
    }));
    expect(tx.treasuryExpensePayment.aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: { accountId: "cash-1", paidAt: { lte: countedAt } },
    }));
  });
});
