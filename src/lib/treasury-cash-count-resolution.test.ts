import { describe, expect, it } from "vitest";
import { requiredCashCountAdjustment } from "./treasury-cash-count-resolution";

describe("cash count resolution adjustment matching", () => {
  it("requires an increase when physical cash exceeds the ledger", () => {
    expect(requiredCashCountAdjustment(1250n)).toEqual({ direction: "INCREASE", amountMinor: 1250n });
  });

  it("requires a decrease when physical cash is below the ledger", () => {
    expect(requiredCashCountAdjustment(-725n)).toEqual({ direction: "DECREASE", amountMinor: 725n });
  });

  it("does not require an adjustment for a balanced count", () => {
    expect(requiredCashCountAdjustment(0n)).toBeNull();
  });
});
