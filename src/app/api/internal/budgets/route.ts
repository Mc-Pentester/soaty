import { Currency, ExpenseApprovalStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const amount = z.string().regex(/^\\d{1,12}(?:\\.\\d{1,2})?$/).transform((value) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE");

const createSchema = z.object({
  name: z.string().trim().min(3).max(160),
  amount,
  currency: z.nativeEnum(Currency),
  campaignId: z.string().min(1).max(64).nullable().optional(),
  programId: z.string().min(1).max(64).nullable().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  reason: z.string().trim().min(3).max(500),
}).refine((v) => Boolean(v.campaignId) !== Boolean(v.programId), "EXACTLY_ONE_BUDGET_SCOPE")
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), "INVALID_BUDGET_PERIOD");

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "BUDGET_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("budgets:read");
    const budgets = await prisma.budget.findMany({
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        campaign: { select: { id: true, title: true } },
        program: { select: { id: true, title: true } },
      },
    });

    const totals = budgets.length ? await prisma.$queryRaw<Array<{
      budgetId: string; status: string; amountMinor: bigint; paidMinor: bigint; expenseCount: bigint;
    }>>(Prisma.sql`
      SELECT e."budgetId" AS "budgetId",
             a."status"::text AS "status",
             SUM(e."amountMinor")::bigint AS "amountMinor",
             SUM(COALESCE(p."paidMinor", 0))::bigint AS "paidMinor",
             COUNT(*)::bigint AS "expenseCount"
      FROM "Expense" e
      INNER JOIN "ExpenseApproval" a ON a."expenseId" = e."id"
      LEFT JOIN (
        SELECT "expenseId", SUM("amountMinor")::bigint AS "paidMinor"
        FROM "TreasuryExpensePayment"
        GROUP BY "expenseId"
      ) p ON p."expenseId" = e."id"
      WHERE e."budgetId" IN (${Prisma.join(budgets.map((budget) => budget.id))})
        AND a."status" IN ('PENDING', 'CHANGES_REQUESTED', 'APPROVED')
      GROUP BY e."budgetId", a."status"
    `) : [];

    const totalsByBudget = new Map<string, { pending: bigint; approved: bigint; paid: bigint; count: number }>();
    for (const row of totals) {
      const current = totalsByBudget.get(row.budgetId) ?? { pending: 0n, approved: 0n, paid: 0n, count: 0 };
      if (row.status === "PENDING" || row.status === "CHANGES_REQUESTED") current.pending += row.amountMinor;
      if (row.status === "APPROVED") {
        current.approved += row.amountMinor;
        current.paid += row.paidMinor;
      }
      current.count += Number(row.expenseCount);
      totalsByBudget.set(row.budgetId, current);
    }

    return NextResponse.json({
      budgets: budgets.map((budget) => {
        const totals = totalsByBudget.get(budget.id) ?? { pending: 0n, approved: 0n, paid: 0n, count: 0 };
        const committed = totals.pending + totals.approved;
        return {
          ...budget,
          amountMinor: budget.amountMinor.toString(),
          pendingMinor: totals.pending.toString(),
          approvedMinor: totals.approved.toString(),
          committedMinor: committed.toString(),
          paidMinor: totals.paid.toString(),
          availableMinor: (budget.amountMinor - committed).toString(),
          actualMinor: totals.approved.toString(),
          expenseCount: totals.count,
          scopeName: budget.campaign?.title ?? budget.program?.title ?? "Cible inconnue",
          scopeType: budget.campaignId ? "CAMPAIGN" : "PROGRAM",
        };
      }),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("budgets:create");
    const input = createSchema.parse(await parseJsonBody(request));
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    const created = await prisma.$transaction(async (tx) => {
      if (input.campaignId) {
        const campaign = await tx.campaign.findUnique({ where: { id: input.campaignId }, select: { id: true } });
        if (!campaign) throw new Error("BUDGET_SCOPE_NOT_FOUND");
      }
      if (input.programId) {
        const program = await tx.humanitarianProgram.findUnique({ where: { id: input.programId }, select: { id: true } });
        if (!program) throw new Error("BUDGET_SCOPE_NOT_FOUND");
      }
      const overlap = await tx.budget.findFirst({
        where: {
          currency: input.currency,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          ...(input.campaignId ? { campaignId: input.campaignId } : { programId: input.programId }),
        },
        select: { id: true },
      });
      if (overlap) throw new Error("BUDGET_PERIOD_OVERLAP");
      const budget = await tx.budget.create({
        data: {
          name: input.name,
          amountMinor: input.amount,
          currency: input.currency,
          campaignId: input.campaignId ?? null,
          programId: input.programId ?? null,
          startsAt,
          endsAt,
        },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "Budget", entityId: budget.id, budgetId: budget.id, actorId: actor.id, reason: input.reason,
          after: { name: budget.name, amountMinor: budget.amountMinor.toString(), currency: budget.currency, campaignId: budget.campaignId, programId: budget.programId, startsAt: budget.startsAt.toISOString(), endsAt: budget.endsAt.toISOString() },
        },
      });
      return budget;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ budget: { ...created, amountMinor: created.amountMinor.toString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "BUDGET_SCOPE_NOT_FOUND") return NextResponse.json({ error: "BUDGET_SCOPE_NOT_FOUND" }, { status: 404 });
    if (error instanceof Error && error.message === "BUDGET_PERIOD_OVERLAP") return NextResponse.json({ error: "BUDGET_PERIOD_OVERLAP" }, { status: 409 });
    return fail(error);
  }
}
