import { NextResponse } from "next/server";
import { TreasuryBankLineDirection, TreasuryBankMatchType } from "@prisma/client";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Candidate = { id: string; type: TreasuryBankMatchType; amountMinor: bigint; occurredAt: Date; direction: TreasuryBankLineDirection; description: string; reference: string | null };
const day = 86_400_000;

export async function GET(request: Request) {
  try {
    await requirePermission("treasury:read");
    const statementId = new URL(request.url).searchParams.get("statementId");
    if (!statementId) return NextResponse.json({ error: "STATEMENT_ID_REQUIRED" }, { status: 400 });
    const statement = await prisma.treasuryBankStatement.findUnique({ where: { id: statementId }, include: { lines: { orderBy: { occurredAt: "asc" } } } });
    if (!statement) return NextResponse.json({ error: "STATEMENT_NOT_FOUND" }, { status: 404 });
    const accountId = statement.accountId;
    const [adjustments, transfers, allocations, payments] = await Promise.all([
      prisma.treasuryAdjustment.findMany({ where: { accountId, occurredAt: { gte: statement.periodStart, lte: statement.periodEnd } }, select: { id: true, amountMinor: true, occurredAt: true, direction: true, reason: true, reference: true }, take: 1000 }),
      prisma.treasuryTransfer.findMany({ where: { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }], occurredAt: { gte: statement.periodStart, lte: statement.periodEnd } }, select: { id: true, amountMinor: true, occurredAt: true, reason: true, reference: true, fromAccountId: true, toAccountId: true }, take: 1000 }),
      prisma.treasuryDonationAllocation.findMany({ where: { accountId, allocatedAt: { gte: statement.periodStart, lte: statement.periodEnd } }, select: { id: true, amountMinor: true, allocatedAt: true, reason: true }, take: 1000 }),
      prisma.treasuryExpensePayment.findMany({ where: { accountId, paidAt: { gte: statement.periodStart, lte: statement.periodEnd } }, select: { id: true, amountMinor: true, paidAt: true, reason: true, reference: true }, take: 1000 }),
    ]);
    const candidates: Candidate[] = [
      ...adjustments.map(row => ({ id: row.id, type: TreasuryBankMatchType.ADJUSTMENT, amountMinor: row.amountMinor, occurredAt: row.occurredAt, direction: row.direction === "INCREASE" ? TreasuryBankLineDirection.CREDIT : TreasuryBankLineDirection.DEBIT, description: row.reason, reference: row.reference })),
      ...transfers.map(row => ({ id: row.id, type: row.toAccountId === accountId ? TreasuryBankMatchType.TRANSFER_IN : TreasuryBankMatchType.TRANSFER_OUT, amountMinor: row.amountMinor, occurredAt: row.occurredAt, direction: row.toAccountId === accountId ? TreasuryBankLineDirection.CREDIT : TreasuryBankLineDirection.DEBIT, description: row.reason, reference: row.reference })),
      ...allocations.map(row => ({ id: row.id, type: TreasuryBankMatchType.DONATION_ALLOCATION, amountMinor: row.amountMinor, occurredAt: row.allocatedAt, direction: TreasuryBankLineDirection.CREDIT, description: row.reason, reference: null })),
      ...payments.map(row => ({ id: row.id, type: TreasuryBankMatchType.EXPENSE_PAYMENT, amountMinor: row.amountMinor, occurredAt: row.paidAt, direction: TreasuryBankLineDirection.DEBIT, description: row.reason, reference: row.reference })),
    ];
    const used = await prisma.treasuryBankStatementLine.findMany({ where: { matchedEntryId: { in: candidates.map(row => row.id) }, matchedType: { not: null } }, select: { matchedType: true, matchedEntryId: true } });
    const usedKeys = new Set(used.map(row => row.matchedType + ":" + row.matchedEntryId));
    const suggestions = statement.lines.filter(line => !line.matchedEntryId).map(line => {
      const matches = candidates.flatMap(candidate => {
        if (candidate.amountMinor !== line.amountMinor || candidate.direction !== line.direction || usedKeys.has(candidate.type + ":" + candidate.id)) return [];
        const delta = Math.abs(candidate.occurredAt.getTime() - line.occurredAt.getTime());
        if (delta > 3 * day) return [];
        const refMatch = Boolean(line.reference && candidate.reference && line.reference.toLowerCase() === candidate.reference.toLowerCase());
        const score = refMatch ? 100 : delta <= day ? 90 : 75;
        return [{ id: candidate.id, type: candidate.type, amountMinor: candidate.amountMinor.toString(), occurredAt: candidate.occurredAt.toISOString(), description: candidate.description, reference: candidate.reference, score }];
      }).sort((a,b) => b.score - a.score || a.occurredAt.localeCompare(b.occurredAt)).slice(0,5);
      return { lineId: line.id, candidates: matches };
    });
    return NextResponse.json({ suggestions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
