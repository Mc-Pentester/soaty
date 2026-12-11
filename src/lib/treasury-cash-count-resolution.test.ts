import { describe, expect, it } from "vitest";
import { matchesCashCountAdjustment, requiredCashCountAdjustment } from "./treasury-cash-count-resolution";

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

describe("cash count adjustment linkage", () => {
  const countedAt = new Date("2026-12-11T15:00:00.000Z");

  it("accepts only the exact post-count adjustment", () => {
    expect(matchesCashCountAdjustment(500n, {
      direction: "INCREASE", amountMinor: 500n, occurredAt: new Date("2026-12-11T15:01:00.000Z"),
    }, countedAt)).toBe(true);
  });

  it("rejects an adjustment with the wrong direction or amount", () => {
    expect(matchesCashCountAdjustment(500n, {
      direction: "DECREASE", amountMinor: 500n, occurredAt: new Date("2026-12-11T15:01:00.000Z"),
    }, countedAt)).toBe(false);
    expect(matchesCashCountAdjustment(500n, {
      direction: "INCREASE", amountMinor: 499n, occurredAt: new Date("2026-12-11T15:01:00.000Z"),
    }, countedAt)).toBe(false);
  });

  it("rejects adjustments dated before the physical count", () => {
    expect(matchesCashCountAdjustment(-500n, {
      direction: "DECREASE", amountMinor: 500n, occurredAt: new Date("2026-12-11T14:59:59.999Z"),
    }, countedAt)).toBe(false);
  });
});
