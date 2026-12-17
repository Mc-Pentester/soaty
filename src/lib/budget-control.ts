export function isBudgetLimitExceeded(budgetMinor: bigint, committedMinor: bigint, requestedMinor: bigint): boolean {
  if (budgetMinor <= 0n || committedMinor < 0n || requestedMinor <= 0n) {
    throw new Error("INVALID_BUDGET_AMOUNT");
  }
  return committedMinor + requestedMinor > budgetMinor;
}
