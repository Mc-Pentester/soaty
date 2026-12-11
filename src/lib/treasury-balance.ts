import { Prisma } from "@prisma/client";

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

export async function getTreasuryAccountBalance(tx: Prisma.TransactionClient, accountId: string) {
  const account = await tx.treasuryAccount.findUnique({
    where: { id: accountId }, select: { openingBalanceMinor: true },
  });
  if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
  const [adjustments, incoming, outgoing, allocations, payments] = await Promise.all([
    tx.treasuryAdjustment.groupBy({ by: ["direction"], where: { accountId }, _sum: { amountMinor: true } }),
    tx.treasuryTransfer.aggregate({ where: { toAccountId: accountId }, _sum: { amountMinor: true } }),
    tx.treasuryTransfer.aggregate({ where: { fromAccountId: accountId }, _sum: { amountMinor: true } }),
    tx.treasuryDonationAllocation.aggregate({ where: { accountId }, _sum: { amountMinor: true } }),
    tx.treasuryExpensePayment.aggregate({ where: { accountId }, _sum: { amountMinor: true } }),
  ]);
  return calculateTreasuryBalanceMinor({
    openingBalanceMinor: account.openingBalanceMinor,
    adjustmentIncreasesMinor: adjustments.find((row) => row.direction === "INCREASE")?._sum.amountMinor ?? 0n,
    adjustmentDecreasesMinor: adjustments.find((row) => row.direction === "DECREASE")?._sum.amountMinor ?? 0n,
    transfersIncomingMinor: incoming._sum.amountMinor ?? 0n,
    transfersOutgoingMinor: outgoing._sum.amountMinor ?? 0n,
    donationAllocationsMinor: allocations._sum.amountMinor ?? 0n,
    expensePaymentsMinor: payments._sum.amountMinor ?? 0n,
  });
}


/** Computes the ledger balance at a historical instant without including later movements. */
export async function getTreasuryAccountBalanceAt(tx: Prisma.TransactionClient, accountId: string, countedAt: Date) {
  const account = await tx.treasuryAccount.findUnique({
    where: { id: accountId }, select: { openingBalanceMinor: true },
  });
  if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
  const [adjustments, incoming, outgoing, allocations, payments] = await Promise.all([
    tx.treasuryAdjustment.groupBy({ by: ["direction"], where: { accountId, occurredAt: { lte: countedAt } }, _sum: { amountMinor: true } }),
    tx.treasuryTransfer.aggregate({ where: { toAccountId: accountId, occurredAt: { lte: countedAt } }, _sum: { amountMinor: true } }),
    tx.treasuryTransfer.aggregate({ where: { fromAccountId: accountId, occurredAt: { lte: countedAt } }, _sum: { amountMinor: true } }),
    tx.treasuryDonationAllocation.aggregate({ where: { accountId, allocatedAt: { lte: countedAt } }, _sum: { amountMinor: true } }),
    tx.treasuryExpensePayment.aggregate({ where: { accountId, paidAt: { lte: countedAt } }, _sum: { amountMinor: true } }),
  ]);
  return calculateTreasuryBalanceMinor({
    openingBalanceMinor: account.openingBalanceMinor,
    adjustmentIncreasesMinor: adjustments.find(row => row.direction === "INCREASE")?._sum.amountMinor ?? 0n,
    adjustmentDecreasesMinor: adjustments.find(row => row.direction === "DECREASE")?._sum.amountMinor ?? 0n,
    transfersIncomingMinor: incoming._sum.amountMinor ?? 0n,
    transfersOutgoingMinor: outgoing._sum.amountMinor ?? 0n,
    donationAllocationsMinor: allocations._sum.amountMinor ?? 0n,
    expensePaymentsMinor: payments._sum.amountMinor ?? 0n,
  });
}
