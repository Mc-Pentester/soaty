import { describe, expect, it } from "vitest";
import { addMoney, formatMoney } from "./money";

describe("money safety", () => {
  it("adds values only in the same currency", () => {
    expect(addMoney({ amountMinor: 1250n, currency: "HTG" }, { amountMinor: 250n, currency: "HTG" })).toEqual({ amountMinor: 1500n, currency: "HTG" });
  });
  it("rejects cross-currency addition", () => {
    expect(() => addMoney({ amountMinor: 100n, currency: "HTG" }, { amountMinor: 100n, currency: "USD" })).toThrow("CURRENCY_MISMATCH");
  });
  it("formats a currency-labelled amount", () => {
    expect(formatMoney({ amountMinor: 123450n, currency: "USD" }, "en-US")).toContain("1,234.50");
  });
});
