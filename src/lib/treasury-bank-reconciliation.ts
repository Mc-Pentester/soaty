export function calculateBankStatementClosingBalance(
  openingBalanceMinor: bigint,
  lines: readonly { direction: "CREDIT" | "DEBIT"; amountMinor: bigint }[],
): bigint {
  return lines.reduce(
    (balance, line) => balance + (line.direction === "CREDIT" ? line.amountMinor : -line.amountMinor),
    openingBalanceMinor,
  );
}

export function isBankStatementBalanced(
  openingBalanceMinor: bigint,
  closingBalanceMinor: bigint,
  lines: readonly { direction: "CREDIT" | "DEBIT"; amountMinor: bigint; matchedEntryId: string | null }[],
): boolean {
  return lines.length > 0
    && lines.every(line => line.matchedEntryId !== null)
    && calculateBankStatementClosingBalance(openingBalanceMinor, lines) === closingBalanceMinor;
}
