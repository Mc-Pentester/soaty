import { ExpenseApprovalStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { getTreasuryAccountBalance } from "@/lib/treasury-balance";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  expenseId: z.string().min(1).max(64),
  accountId: z.string().min(1).max(64),
  amount: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  }).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE"),
  paidAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(500),
  reference: z.string().trim().max(100).optional(),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "TREASURY_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const [payments, approvedExpenses] = await Promise.all([
      prisma.treasuryExpensePayment.findMany({
        take: 100, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
        include: { expense: { select: { id: true, description: true, currency: true } }, account: { select: { id: true, name: true, currency: true } } },
      }),
      prisma.expense.findMany({
        where: { approval: { is: { status: ExpenseApprovalStatus.APPROVED } } },
        orderBy: [{ incurredAt: "desc" }, { id: "asc" }],
        select: { id: true, description: true, amountMinor: true, currency: true },
      }),
    ]);
    const paidGroups = approvedExpenses.length ? await prisma.treasuryExpensePayment.groupBy({
      by: ["expenseId"], where: { expenseId: { in: approvedExpenses.map((row) => row.id) } }, _sum: { amountMinor: true },
    }) : [];
    const paidByExpense = new Map(paidGroups.map((group) => [group.expenseId, group._sum.amountMinor ?? 0n]));
    return NextResponse.json({
      payments: payments.map((row) => ({ ...row, amountMinor: row.amountMinor.toString(), paidAt: row.paidAt.toISOString() })),
      approvedExpenses: approvedExpenses.map((row) => {
        const paidMinor = paidByExpense.get(row.id) ?? 0n;
        return { ...row, amountMinor: row.amountMinor.toString(), paidMinor: paidMinor.toString(), remainingMinor: (row.amountMinor - paidMinor).toString() };
      }).filter((row) => BigInt(row.remainingMinor) > 0n),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = schema.parse(await parseJsonBody(request));
    const payment = await prisma.$transaction(async (tx) => {
      const [expense, account, alreadyPaid] = await Promise.all([
        tx.expense.findUnique({ where: { id: input.expenseId }, select: { id: true, description: true, amountMinor: true, currency: true, approval: { select: { status: true } } } }),
        tx.treasuryAccount.findUnique({ where: { id: input.accountId }, select: { id: true, name: true, currency: true, active: true } }),
        tx.treasuryExpensePayment.aggregate({ where: { expenseId: input.expenseId }, _sum: { amountMinor: true } }),
      ]);
      if (!expense) throw new Error("EXPENSE_NOT_FOUND");
      if (expense.approval?.status !== ExpenseApprovalStatus.APPROVED) throw new Error("EXPENSE_NOT_APPROVED");
      if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (!account.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      if (account.currency !== expense.currency) throw new Error("TREASURY_CURRENCY_MISMATCH");
      const remaining = expense.amountMinor - (alreadyPaid._sum.amountMinor ?? 0n);
      if (input.amount > remaining) throw new Error("EXPENSE_PAYMENT_EXCEEDS_REMAINING");
      const balance = await getTreasuryAccountBalance(tx, account.id);
      if (input.amount > balance) throw new Error("INSUFFICIENT_TREASURY_BALANCE");
      const created = await tx.treasuryExpensePayment.create({
        data: { expenseId: expense.id, accountId: account.id, amountMinor: input.amount, paidAt: new Date(input.paidAt), reason: input.reason, reference: input.reference || null, recordedById: actor.id },
        include: { expense: { select: { id: true, description: true, currency: true } }, account: { select: { id: true, name: true, currency: true } } },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "TreasuryExpensePayment", entityId: created.id, actorId: actor.id, reason: input.reason,
          after: { expenseId: expense.id, description: expense.description, accountId: account.id, accountName: account.name, amountMinor: created.amountMinor.toString(), currency: expense.currency, paidAt: created.paidAt.toISOString(), reference: created.reference } },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ payment: { ...payment, amountMinor: payment.amountMinor.toString(), paidAt: payment.paidAt.toISOString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "EXPENSE_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["EXPENSE_NOT_APPROVED", "TREASURY_ACCOUNT_INACTIVE", "TREASURY_CURRENCY_MISMATCH", "EXPENSE_PAYMENT_EXCEEDS_REMAINING", "INSUFFICIENT_TREASURY_BALANCE"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    return fail(error);
  }
}
