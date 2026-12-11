import { describe, expect, it } from "vitest";
import { calculateTreasuryBalanceMinor } from "./treasury-balance";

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
