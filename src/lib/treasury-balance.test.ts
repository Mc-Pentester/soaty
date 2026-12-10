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
