import { describe, expect, it } from "vitest";
import { capBankStatementLines, TREASURY_INTEGRITY_SCAN_LIMIT } from "./treasury-integrity-scan";

describe("treasury integrity bank statement scan limits", () => {
  it("keeps exactly 1,000 bank lines without marking the scan truncated", () => {
    const lines = Array.from({ length: TREASURY_INTEGRITY_SCAN_LIMIT }, (_, index) => ({ id: index }));
    const result = capBankStatementLines([{ id: "statement", lines }]);

    expect(result.truncated).toBe(false);
    expect(result.statements[0].lines).toHaveLength(TREASURY_INTEGRITY_SCAN_LIMIT);
  });

  it("caps bank lines at 1,000 and marks the scan truncated when an extra line exists", () => {
    const lines = Array.from({ length: TREASURY_INTEGRITY_SCAN_LIMIT + 1 }, (_, index) => ({ id: index }));
    const result = capBankStatementLines([{ id: "statement", lines }]);

    expect(result.truncated).toBe(true);
    expect(result.statements[0].lines).toHaveLength(TREASURY_INTEGRITY_SCAN_LIMIT);
    expect(result.statements[0].lines.at(-1)).toEqual({ id: TREASURY_INTEGRITY_SCAN_LIMIT - 1 });
  });

  it("marks the whole scan truncated when any statement exceeds the limit", () => {
    const result = capBankStatementLines([
      { id: "within-limit", lines: [{ id: "line-1" }] },
      { id: "overflow", lines: Array.from({ length: TREASURY_INTEGRITY_SCAN_LIMIT + 1 }, (_, index) => ({ id: index })) },
    ]);

    expect(result.truncated).toBe(true);
    expect(result.statements[0].lines).toHaveLength(1);
    expect(result.statements[1].lines).toHaveLength(TREASURY_INTEGRITY_SCAN_LIMIT);
  });
});
