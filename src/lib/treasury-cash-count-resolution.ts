export function requiredCashCountAdjustment(differenceMinor: bigint) {
  if (differenceMinor === 0n) return null;
  return {
    direction: differenceMinor > 0n ? "INCREASE" as const : "DECREASE" as const,
    amountMinor: differenceMinor > 0n ? differenceMinor : -differenceMinor,
  };
}

export function matchesCashCountAdjustment(
  differenceMinor: bigint,
  adjustment: { direction: "INCREASE" | "DECREASE"; amountMinor: bigint; occurredAt: Date },
  countedAt: Date,
) {
  const required = requiredCashCountAdjustment(differenceMinor);
  return required !== null
    && adjustment.direction === required.direction
    && adjustment.amountMinor === required.amountMinor
    && adjustment.occurredAt >= countedAt;
}
