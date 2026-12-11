import { Prisma, TreasuryBankLineDirection, TreasuryBankMatchType, TreasuryBankStatementStatus, TreasuryAccountType } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { isBankStatementBalanced } from "@/lib/treasury-bank-reconciliation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((v) => {
  const [whole, fraction = ""] = v.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine(v => v > 0n);
const createSchema = z.object({
  accountId: z.string().min(1).max(64),
  periodStart: z.string().datetime({ offset: true }),
  periodEnd: z.string().datetime({ offset: true }),
  openingBalance: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform(v => { const [w,f=""]=v.split("."); return BigInt(w)*100n+BigInt(f.padEnd(2,"0")); }),
  closingBalance: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform(v => { const [w,f=""]=v.split("."); return BigInt(w)*100n+BigInt(f.padEnd(2,"0")); }),
});
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add_line"), statementId: z.string().min(1), direction: z.nativeEnum(TreasuryBankLineDirection), amount, occurredAt: z.string().datetime({ offset: true }), description: z.string().trim().min(2).max(250), reference: z.string().trim().max(100).optional() }),
  z.object({ action: z.literal("import_lines"), statementId: z.string().min(1), rows: z.array(z.object({ direction: z.nativeEnum(TreasuryBankLineDirection), amount, occurredAt: z.string().datetime({ offset: true }), description: z.string().trim().min(2).max(250), reference: z.string().trim().max(100).optional() })).min(1).max(1000) }),
  z.object({ action: z.literal("match"), statementId: z.string().min(1), lineId: z.string().min(1), matchedType: z.nativeEnum(TreasuryBankMatchType), matchedEntryId: z.string().min(1) }),
  z.object({ action: z.literal("finalize"), statementId: z.string().min(1) }),
]);

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) return NextResponse.json({ error: error.code === "P2002" ? "LEDGER_ENTRY_ALREADY_RECONCILED" : "TREASURY_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const statements = await prisma.treasuryBankStatement.findMany({
      take: 100, orderBy: [{ periodEnd: "desc" }, { createdAt: "desc" }],
      include: { account: { select: { id: true, name: true, currency: true, type: true } }, lines: { orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }] } },
    });
    return NextResponse.json({ statements: statements.map(s => ({
      ...s, openingBalanceMinor: s.openingBalanceMinor.toString(), closingBalanceMinor: s.closingBalanceMinor.toString(),
      lines: s.lines.map(l => ({ ...l, amountMinor: l.amountMinor.toString() })),
    })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = createSchema.parse(await parseJsonBody(request));
    const start = new Date(input.periodStart); const end = new Date(input.periodEnd);
    if (start > end) return NextResponse.json({ error: "INVALID_PERIOD" }, { status: 400 });
    const statement = await prisma.$transaction(async tx => {
      const account = await tx.treasuryAccount.findUnique({ where: { id: input.accountId }, select: { id: true, type: true, currency: true, active: true } });
      if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (account.type !== TreasuryAccountType.BANK) throw new Error("BANK_ACCOUNT_REQUIRED");
      if (!account.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      const [overlap, previous] = await Promise.all([
        tx.treasuryBankStatement.findFirst({ where: { accountId: account.id, periodStart: { lte: end }, periodEnd: { gte: start } }, select: { id: true } }),
        tx.treasuryBankStatement.findFirst({ where: { accountId: account.id, periodEnd: { lt: start } }, orderBy: { periodEnd: "desc" }, select: { status: true, closingBalanceMinor: true } }),
      ]);
      if (overlap) throw new Error("STATEMENT_PERIOD_OVERLAP");
      if (previous && previous.status !== TreasuryBankStatementStatus.RECONCILED) throw new Error("PREVIOUS_STATEMENT_NOT_RECONCILED");
      if (previous && previous.closingBalanceMinor !== input.openingBalance) throw new Error("OPENING_BALANCE_DOES_NOT_MATCH_PREVIOUS");
      const created = await tx.treasuryBankStatement.create({ data: { accountId: account.id, periodStart: start, periodEnd: end, openingBalanceMinor: input.openingBalance, closingBalanceMinor: input.closingBalance, createdById: actor.id }, include: { account: { select: { id: true, name: true, currency: true } } } });
      await tx.auditLog.create({ data: { action: "CREATE", entityType: "TreasuryBankStatement", entityId: created.id, actorId: actor.id, reason: "Ouverture d'un rapprochement bancaire", after: { accountId: account.id, periodStart: start.toISOString(), periodEnd: end.toISOString(), openingBalanceMinor: input.openingBalance.toString(), closingBalanceMinor: input.closingBalance.toString(), currency: account.currency } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ statement: { ...statement, openingBalanceMinor: statement.openingBalanceMinor.toString(), closingBalanceMinor: statement.closingBalanceMinor.toString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["BANK_ACCOUNT_REQUIRED", "TREASURY_ACCOUNT_INACTIVE", "STATEMENT_PERIOD_OVERLAP", "PREVIOUS_STATEMENT_NOT_RECONCILED", "OPENING_BALANCE_DOES_NOT_MATCH_PREVIOUS"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = actionSchema.parse(await parseJsonBody(request));
    const result = await prisma.$transaction(async tx => {
      const statement = await tx.treasuryBankStatement.findUnique({ where: { id: input.statementId }, include: { account: true } });
      if (!statement) throw new Error("STATEMENT_NOT_FOUND");
      if (statement.status !== TreasuryBankStatementStatus.OPEN) throw new Error("STATEMENT_ALREADY_RECONCILED");
      if (input.action === "import_lines") {
        const seen = new Set<string>();
        const rows = input.rows.map(row => {
          const occurredAt = new Date(row.occurredAt);
          if (occurredAt < statement.periodStart || occurredAt > statement.periodEnd) throw new Error("LINE_OUTSIDE_STATEMENT_PERIOD");
          const key = [row.reference?.toLowerCase() || row.description.trim().toLowerCase(), occurredAt.toISOString(), row.direction, row.amount.toString()].join("|");
          if (seen.has(key)) throw new Error("DUPLICATE_IMPORT_ROW");
          seen.add(key);
          return { statementId: statement.id, direction: row.direction, amountMinor: row.amount, occurredAt, description: row.description, reference: row.reference || null };
        });
        const existing = await tx.treasuryBankStatementLine.findMany({ where: { statementId: statement.id }, select: { direction: true, amountMinor: true, occurredAt: true, reference: true, description: true } });
        const existingKeys = new Set(existing.map(row => [row.reference?.toLowerCase() || row.description.trim().toLowerCase(), row.occurredAt.toISOString(), row.direction, row.amountMinor.toString()].join("|")));
        if (rows.some(row => existingKeys.has([row.reference?.toLowerCase() || row.description.trim().toLowerCase(), row.occurredAt.toISOString(), row.direction, row.amountMinor.toString()].join("|")))) throw new Error("DUPLICATE_IMPORT_ROW");
        const created = [];
        for (const row of rows) created.push(await tx.treasuryBankStatementLine.create({ data: row }));
        await tx.auditLog.create({ data: { action: "CREATE", entityType: "TreasuryBankStatementImport", entityId: statement.id, actorId: actor.id, reason: "Import contrôlé d'un relevé bancaire", after: { statementId: statement.id, importedLineCount: created.length, references: created.filter(row => row.reference).length } } });
        return { importedCount: created.length };
      }
      if (input.action === "add_line") {
        const occurredAt = new Date(input.occurredAt);
        if (occurredAt < statement.periodStart || occurredAt > statement.periodEnd) throw new Error("LINE_OUTSIDE_STATEMENT_PERIOD");
        const line = await tx.treasuryBankStatementLine.create({ data: { statementId: statement.id, direction: input.direction, amountMinor: input.amount, occurredAt, description: input.description, reference: input.reference || null } });
        await tx.auditLog.create({ data: { action: "CREATE", entityType: "TreasuryBankStatementLine", entityId: line.id, actorId: actor.id, reason: "Ajout d'une ligne du relevé bancaire", after: { statementId: statement.id, direction: line.direction, amountMinor: line.amountMinor.toString(), occurredAt: line.occurredAt.toISOString(), description: line.description, reference: line.reference } } });
        return { line: { ...line, amountMinor: line.amountMinor.toString() } };
      }
      if (input.action === "match") {
        const line = await tx.treasuryBankStatementLine.findFirst({ where: { id: input.lineId, statementId: statement.id } });
        if (!line) throw new Error("STATEMENT_LINE_NOT_FOUND");
        if (line.matchedEntryId) throw new Error("STATEMENT_LINE_ALREADY_MATCHED");
        const direction = line.direction;
        let entry: { id: string; amountMinor: bigint; occurredAt: Date; accountId: string } | null = null;
        if (input.matchedType === TreasuryBankMatchType.ADJUSTMENT) {
          const row = await tx.treasuryAdjustment.findUnique({ where: { id: input.matchedEntryId }, select: { id: true, amountMinor: true, occurredAt: true, accountId: true, direction: true } });
          if (row && ((row.direction === "INCREASE" && direction === "CREDIT") || (row.direction === "DECREASE" && direction === "DEBIT"))) entry = row;
        } else if (input.matchedType === TreasuryBankMatchType.TRANSFER_IN) {
          const row = await tx.treasuryTransfer.findUnique({ where: { id: input.matchedEntryId }, select: { id: true, amountMinor: true, occurredAt: true, toAccountId: true } });
          if (row && direction === "CREDIT") entry = { ...row, accountId: row.toAccountId };
        } else if (input.matchedType === TreasuryBankMatchType.TRANSFER_OUT) {
          const row = await tx.treasuryTransfer.findUnique({ where: { id: input.matchedEntryId }, select: { id: true, amountMinor: true, occurredAt: true, fromAccountId: true } });
          if (row && direction === "DEBIT") entry = { ...row, accountId: row.fromAccountId };
        } else if (input.matchedType === TreasuryBankMatchType.DONATION_ALLOCATION) {
          const row = await tx.treasuryDonationAllocation.findUnique({ where: { id: input.matchedEntryId }, select: { id: true, amountMinor: true, allocatedAt: true, accountId: true } });
          if (row && direction === "CREDIT") entry = { id: row.id, amountMinor: row.amountMinor, occurredAt: row.allocatedAt, accountId: row.accountId };
        } else if (input.matchedType === TreasuryBankMatchType.EXPENSE_PAYMENT) {
          const row = await tx.treasuryExpensePayment.findUnique({ where: { id: input.matchedEntryId }, select: { id: true, amountMinor: true, paidAt: true, accountId: true } });
          if (row && direction === "DEBIT") entry = { id: row.id, amountMinor: row.amountMinor, occurredAt: row.paidAt, accountId: row.accountId };
        }
        if (!entry) throw new Error("LEDGER_ENTRY_NOT_FOUND_OR_DIRECTION_MISMATCH");
        if (entry.accountId !== statement.accountId) throw new Error("LEDGER_ACCOUNT_MISMATCH");
        if (entry.amountMinor !== line.amountMinor) throw new Error("LEDGER_AMOUNT_MISMATCH");
        if (entry.occurredAt < statement.periodStart || entry.occurredAt > statement.periodEnd) throw new Error("LEDGER_DATE_OUTSIDE_PERIOD");
        const matched = await tx.treasuryBankStatementLine.update({ where: { id: line.id }, data: { matchedType: input.matchedType, matchedEntryId: entry.id, matchedAt: new Date(), matchedById: actor.id } });
        await tx.auditLog.create({ data: { action: "UPDATE", entityType: "TreasuryBankStatementLine", entityId: matched.id, actorId: actor.id, reason: "Rapprochement d'une ligne bancaire avec le registre", before: { matchedEntryId: null }, after: { matchedType: input.matchedType, matchedEntryId: entry.id, amountMinor: line.amountMinor.toString() } } });
        return { line: { ...matched, amountMinor: matched.amountMinor.toString() } };
      }
      const lines = await tx.treasuryBankStatementLine.findMany({ where: { statementId: statement.id } });
      if (!lines.length || lines.some(l => !l.matchedEntryId)) throw new Error("UNMATCHED_STATEMENT_LINES");
      const balanced = isBankStatementBalanced(statement.openingBalanceMinor, statement.closingBalanceMinor, lines);
      if (!balanced) throw new Error("STATEMENT_CLOSING_BALANCE_MISMATCH");
      const calculated = statement.openingBalanceMinor + lines.reduce((sum,l) => sum + (l.direction === "CREDIT" ? l.amountMinor : -l.amountMinor), 0n);
      const finalized = await tx.treasuryBankStatement.update({ where: { id: statement.id }, data: { status: TreasuryBankStatementStatus.RECONCILED, reconciledAt: new Date() } });
      await tx.auditLog.create({ data: { action: "VALIDATE", entityType: "TreasuryBankStatement", entityId: statement.id, actorId: actor.id, reason: "Clôture du rapprochement bancaire", before: { status: statement.status }, after: { status: finalized.status, reconciledAt: finalized.reconciledAt?.toISOString(), lineCount: lines.length, closingBalanceMinor: calculated.toString() } } });
      return { statement: { ...finalized, openingBalanceMinor: finalized.openingBalanceMinor.toString(), closingBalanceMinor: finalized.closingBalanceMinor.toString() } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "STATEMENT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["STATEMENT_ALREADY_RECONCILED","LINE_OUTSIDE_STATEMENT_PERIOD","DUPLICATE_IMPORT_ROW","STATEMENT_LINE_ALREADY_MATCHED","LEDGER_ENTRY_NOT_FOUND_OR_DIRECTION_MISMATCH","LEDGER_ACCOUNT_MISMATCH","LEDGER_AMOUNT_MISMATCH","LEDGER_DATE_OUTSIDE_PERIOD","UNMATCHED_STATEMENT_LINES","STATEMENT_CLOSING_BALANCE_MISMATCH","LEDGER_ENTRY_ALREADY_RECONCILED"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "STATEMENT_LINE_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    return fail(error);
  }
}
