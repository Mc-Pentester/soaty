import { Currency, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { parseReportDateRange } from "@/lib/report-date-range";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;
const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((value) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE");
const schema = z.object({
  description: z.string().trim().min(3).max(240),
  amount,
  currency: z.nativeEnum(Currency),
  category: z.string().trim().min(2).max(60),
  incurredAt: z.string().datetime({ offset: true }),
  budgetId: z.string().min(1).max(64).nullable().optional(),
  campaignId: z.string().min(1).max(64).nullable().optional(),
  programId: z.string().min(1).max(64).nullable().optional(),
  reason: z.string().trim().min(3).max(500),
}).refine((v) => !(v.campaignId && v.programId), { message: "EXPENSE_SCOPE_CONFLICT", path: ["campaignId"] });
function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}
const serialize = (expense: { id: string; description: string; amountMinor: bigint; currency: Currency; category: string; budgetId?: string | null; campaignId?: string | null; programId?: string | null; campaign?: { id: string; title: string } | null; program?: { id: string; title: string } | null; incurredAt: Date; createdAt: Date }) => ({ id: expense.id, description: expense.description, amountMinor: expense.amountMinor.toString(), currency: expense.currency, category: expense.category, budgetId: expense.budgetId ?? null, campaignId: expense.campaignId ?? null, programId: expense.programId ?? null, campaign: expense.campaign ?? null, program: expense.program ?? null, incurredAt: expense.incurredAt, createdAt: expense.createdAt });

export async function GET(request: Request) {
  try {
    await requirePermission("expenses:read");
    const params = new URL(request.url).searchParams;
    const pageValue = Number(params.get("page") ?? "1");
    const currencyValue = params.get("currency");
    const category = (params.get("category") ?? "").trim().slice(0, 60);
    const query = (params.get("q") ?? "").trim().slice(0, 100);
    const scope = (params.get("scope") ?? "").trim();
    if (scope && scope !== "GENERAL" && !/^(CAMPAIGN|PROGRAM):[A-Za-z0-9_-]{1,64}$/.test(scope)) return NextResponse.json({ error: "INVALID_SCOPE" }, { status: 400 });
    if (!Number.isSafeInteger(pageValue) || pageValue < 1) return NextResponse.json({ error: "INVALID_PAGE" }, { status: 400 });
    if (currencyValue && !Object.values(Currency).includes(currencyValue as Currency)) return NextResponse.json({ error: "INVALID_CURRENCY" }, { status: 400 });
    const { from, to } = parseReportDateRange(params.get("from"), params.get("to"));
    const where: Prisma.ExpenseWhereInput = {
      ...(currencyValue ? { currency: currencyValue as Currency } : {}),
      ...(category ? { category } : {}),
      ...(from || to ? { incurredAt: { gte: from ?? undefined, lt: to ?? undefined } } : {}),
      ...(query ? { description: { contains: query, mode: "insensitive" } } : {}),
      ...(scope === "GENERAL" ? { campaignId: null, programId: null } : scope.startsWith("CAMPAIGN:") ? { campaignId: scope.slice(9) } : scope.startsWith("PROGRAM:") ? { programId: scope.slice(8) } : {}),
    };
    const total = await prisma.expense.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(pageValue, totalPages);
    const rows = await prisma.expense.findMany({ where, orderBy: [{ incurredAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { campaign: { select: { id: true, title: true } }, program: { select: { id: true, title: true } }, approval: { select: { status: true, submittedById: true, decidedById: true, decisionReason: true, decidedAt: true } }, documents: { orderBy: { createdAt: "desc" }, select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } } } });
    const paidGroups = rows.length ? await prisma.treasuryExpensePayment.groupBy({ by: ["expenseId"], where: { expenseId: { in: rows.map((row) => row.id) } }, _sum: { amountMinor: true } }) : [];
    const paidByExpense = new Map(paidGroups.map((group) => [group.expenseId, group._sum.amountMinor ?? 0n]));
    return NextResponse.json({ expenses: rows.map((row) => {
      const paidMinor = paidByExpense.get(row.id) ?? 0n;
      return { ...serialize(row), paidMinor: paidMinor.toString(), remainingMinor: (row.amountMinor - paidMinor).toString(), approval: row.approval, documents: row.documents.map((document) => ({ ...document, createdAt: document.createdAt.toISOString() })) };
    }), page, pageSize: PAGE_SIZE, total, totalPages }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_DATE") return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_DATE_RANGE") return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("expenses:create");
    const input = schema.parse(await parseJsonBody(request));
    const expense = await prisma.$transaction(async (tx) => {
      const incurredAt = new Date(input.incurredAt);
      let campaignId = input.campaignId ?? null;
      let programId = input.programId ?? null;
      if (input.budgetId) {
        const budget = await tx.budget.findUnique({ where: { id: input.budgetId } });
        if (!budget) throw new Error("BUDGET_NOT_FOUND");
        if (budget.currency !== input.currency) throw new Error("BUDGET_CURRENCY_MISMATCH");
        if (incurredAt < budget.startsAt || incurredAt >= budget.endsAt) throw new Error("EXPENSE_OUTSIDE_BUDGET_PERIOD");
        if ((campaignId && campaignId !== budget.campaignId) || (programId && programId !== budget.programId)) throw new Error("EXPENSE_SCOPE_BUDGET_MISMATCH");
        if (!campaignId && !programId) { campaignId = budget.campaignId; programId = budget.programId; }
      }
      if (campaignId && !await tx.campaign.findUnique({ where: { id: campaignId }, select: { id: true } })) throw new Error("EXPENSE_SCOPE_NOT_FOUND");
      if (programId && !await tx.humanitarianProgram.findUnique({ where: { id: programId }, select: { id: true } })) throw new Error("EXPENSE_SCOPE_NOT_FOUND");
      const created = await tx.expense.create({
        data: { description: input.description, amountMinor: input.amount, currency: input.currency, category: input.category, incurredAt, budgetId: input.budgetId ?? null, campaignId, programId },
      });
      await tx.expenseApproval.create({ data: { expenseId: created.id, submittedById: actor.id } });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "Expense", entityId: created.id, expenseId: created.id, actorId: actor.id, reason: input.reason,
          after: { description: created.description, amountMinor: created.amountMinor.toString(), currency: created.currency, category: created.category, budgetId: created.budgetId, campaignId: created.campaignId, programId: created.programId, incurredAt: created.incurredAt.toISOString() },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ expense: serialize(expense) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && ["BUDGET_NOT_FOUND", "EXPENSE_SCOPE_NOT_FOUND"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["BUDGET_CURRENCY_MISMATCH", "EXPENSE_OUTSIDE_BUDGET_PERIOD", "EXPENSE_SCOPE_BUDGET_MISMATCH"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    return fail(error);
  }
}
