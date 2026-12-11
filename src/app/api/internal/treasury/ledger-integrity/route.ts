import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { inspectTreasuryIntegrity } from "@/lib/treasury-integrity";
import { capBankStatementLines, TREASURY_INTEGRITY_SCAN_LIMIT } from "@/lib/treasury-integrity-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const SCAN_LIMIT = TREASURY_INTEGRITY_SCAN_LIMIT;

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const [accounts, adjustments, transfers, allocations, payments, counts, statements] = await Promise.all([
      prisma.treasuryAccount.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, select: { id: true, name: true, currency: true, openingBalanceMinor: true, active: true } }),
      prisma.treasuryAdjustment.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, select: { id: true, accountId: true, direction: true, amountMinor: true } }),
      prisma.treasuryTransfer.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, select: { id: true, fromAccountId: true, toAccountId: true, amountMinor: true } }),
      prisma.treasuryDonationAllocation.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, include: { account: { select: { currency: true } }, donation: { select: { amountMinor: true, currency: true, status: true } } } }),
      prisma.treasuryExpensePayment.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, include: { account: { select: { currency: true } }, expense: { select: { amountMinor: true, currency: true, approval: { select: { status: true } } } } } }),
      prisma.treasuryCashCount.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, include: { resolution: { include: { adjustment: { select: { accountId: true, direction: true, amountMinor: true, occurredAt: true } } } } } }),
      prisma.treasuryBankStatement.findMany({ take: SCAN_LIMIT, orderBy: { id: "asc" }, include: { lines: { take: SCAN_LIMIT + 1, orderBy: { id: "asc" }, select: { direction: true, amountMinor: true, matchedEntryId: true, matchedType: true, matchedAt: true, matchedById: true } } } }),
    ]);

    const cappedStatements = capBankStatementLines(statements);
    const report = inspectTreasuryIntegrity({
      accounts,
      adjustments,
      transfers,
      allocations: allocations.map(row => ({
        id: row.id, donationId: row.donationId, accountId: row.accountId, amountMinor: row.amountMinor,
        accountCurrency: row.account.currency, donationAmountMinor: row.donation.amountMinor,
        donationCurrency: row.donation.currency, donationStatus: row.donation.status,
      })),
      expensePayments: payments.map(row => ({
        id: row.id, expenseId: row.expenseId, accountId: row.accountId, amountMinor: row.amountMinor,
        accountCurrency: row.account.currency, expenseAmountMinor: row.expense.amountMinor,
        expenseCurrency: row.expense.currency, approvalStatus: row.expense.approval?.status ?? null,
      })),
      cashCounts: counts.map(row => ({
        id: row.id, accountId: row.accountId, expectedBalanceMinor: row.expectedBalanceMinor,
        countedBalanceMinor: row.countedBalanceMinor, differenceMinor: row.differenceMinor, countedAt: row.countedAt,
        resolution: row.resolution ? { status: row.resolution.status, adjustment: row.resolution.adjustment } : null,
      })),
      bankStatements: cappedStatements.statements.map(row => ({
        id: row.id, status: row.status, openingBalanceMinor: row.openingBalanceMinor,
        closingBalanceMinor: row.closingBalanceMinor, lines: row.lines,
      })),
    });
    const truncated = cappedStatements.truncated || [accounts, adjustments, transfers, allocations, payments, counts, statements].some(rows => rows.length === SCAN_LIMIT);
    return NextResponse.json({
      ...report,
      summary: { ...report.summary, healthy: report.summary.healthy && !truncated },
      complete: !truncated,
      truncated,
      scanLimitPerCollection: SCAN_LIMIT,
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    return NextResponse.json({ error: "TREASURY_INTEGRITY_UNAVAILABLE" }, { status: 500 });
  }
}
