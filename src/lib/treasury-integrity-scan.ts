export const TREASURY_INTEGRITY_SCAN_LIMIT = 1000;

export function capBankStatementLines<T extends { lines: unknown[] }>(
  statements: T[],
  limit = TREASURY_INTEGRITY_SCAN_LIMIT,
) {
  let truncated = false;
  const capped = statements.map(statement => {
    if (statement.lines.length > limit) truncated = true;
    return { ...statement, lines: statement.lines.slice(0, limit) };
  });
  return { statements: capped, truncated };
}
