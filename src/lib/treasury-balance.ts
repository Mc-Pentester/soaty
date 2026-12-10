export function calculateTreasuryBalanceMinor(input: {
  openingBalanceMinor: bigint;
  adjustmentIncreasesMinor: bigint;
  adjustmentDecreasesMinor: bigint;
  transfersIncomingMinor: bigint;
  transfersOutgoingMinor: bigint;
  donationAllocationsMinor?: bigint;
  expensePaymentsMinor?: bigint;
}): bigint {
  return input.openingBalanceMinor
    + input.adjustmentIncreasesMinor
    - input.adjustmentDecreasesMinor
    + input.transfersIncomingMinor
    - input.transfersOutgoingMinor
    + (input.donationAllocationsMinor ?? 0n)
    - (input.expensePaymentsMinor ?? 0n);
}
