import { describe, expect, it } from "vitest";
import { parseReportDateRange } from "./report-date-range";

describe("parseReportDateRange", () => {
  it("converts a Haiti calendar day to a half-open UTC interval", () => {
    const range = parseReportDateRange("2026-12-09", "2026-12-09");
    expect(range.from?.toISOString()).toBe("2026-12-09T05:00:00.000Z");
    expect(range.to?.toISOString()).toBe("2026-12-10T05:00:00.000Z");
  });

  it("uses the correct UTC offset across Haiti daylight-saving transitions", () => {
    const before = parseReportDateRange("2026-03-07", "2026-03-07");
    const after = parseReportDateRange("2026-03-09", "2026-03-09");
    expect(before.from?.toISOString()).toBe("2026-03-07T05:00:00.000Z");
    expect(after.from?.toISOString()).toBe("2026-03-09T04:00:00.000Z");
  });

  it("rejects impossible calendar dates", () => {
    expect(() => parseReportDateRange("2026-02-30", null)).toThrow("INVALID_DATE");
  });

  it("rejects a reversed date range", () => {
    expect(() => parseReportDateRange("2026-12-10", "2026-12-09")).toThrow("INVALID_DATE_RANGE");
  });

  it("supports open-ended ranges", () => {
    expect(parseReportDateRange("2026-12-09", null).to).toBeNull();
    expect(parseReportDateRange(null, "2026-12-09").from).toBeNull();
  });
});
