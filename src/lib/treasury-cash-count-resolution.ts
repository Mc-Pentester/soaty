export function requiredCashCountAdjustment(differenceMinor: bigint) {
  if (differenceMinor === 0n) return null;
  return {
    direction: differenceMinor > 0n ? "INCREASE" as const : "DECREASE" as const,
    amountMinor: differenceMinor > 0n ? differenceMinor : -differenceMinor,
  };
}
