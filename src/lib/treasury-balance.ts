export function calculateTreasuryBalanceMinor(input: {
  openingBalanceMinor: bigint;
  adjustmentIncreasesMinor: bigint;
  adjustmentDecreasesMinor: bigint;
  transfersIncomingMinor: bigint;
  transfersOutgoingMinor: bigint;
}): bigint {
  return input.openingBalanceMinor
    + input.adjustmentIncreasesMinor
    - input.adjustmentDecreasesMinor
    + input.transfersIncomingMinor
    - input.transfersOutgoingMinor;
}
