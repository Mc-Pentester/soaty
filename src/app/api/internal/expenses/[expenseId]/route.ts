import { Currency, ExpenseApprovalStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "EXPENSE_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function PATCH(request: Request, context: { params: Promise<{ expenseId: string }> }) {
  try {
    const actor = await requirePermission("expenses:create");
    const { expenseId } = await context.params;
    const input = schema.parse(await parseJsonBody(request));
    const updated = await prisma.$transaction(async (tx) => {
      const approval = await tx.expenseApproval.findUnique({
        where: { expenseId },
        include: { expense: true },
      });
      if (!approval) throw new Error("EXPENSE_NOT_FOUND");
      if (approval.status !== ExpenseApprovalStatus.CHANGES_REQUESTED) throw new Error("EXPENSE_NOT_EDITABLE");
      if (approval.submittedById !== actor.id) throw new Error("EXPENSE_OWNER_REQUIRED");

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

      const before = {
        description: approval.expense.description,
        amountMinor: approval.expense.amountMinor.toString(),
        currency: approval.expense.currency,
        category: approval.expense.category,
        budgetId: approval.expense.budgetId,
        campaignId: approval.expense.campaignId,
        programId: approval.expense.programId,
        incurredAt: approval.expense.incurredAt.toISOString(),
      };
      const expense = await tx.expense.update({
        where: { id: expenseId },
        data: {
          description: input.description,
          amountMinor: input.amount,
          currency: input.currency,
          category: input.category,
          incurredAt,
          budgetId: input.budgetId ?? null,
          campaignId,
          programId,
        },
      });
      await tx.expenseApproval.update({
        where: { id: approval.id },
        data: {
          status: ExpenseApprovalStatus.PENDING,
          submittedById: actor.id,
          decidedById: null,
          decidedAt: null,
          decisionReason: null,
        },
      });
      await tx.auditLog.create({
        data: {
          action: "UPDATE",
          entityType: "Expense",
          entityId: expense.id,
          expenseId: expense.id,
          actorId: actor.id,
          reason: input.reason,
          before,
          after: {
            description: expense.description,
            amountMinor: expense.amountMinor.toString(),
            currency: expense.currency,
            category: expense.category,
            budgetId: expense.budgetId,
            campaignId: expense.campaignId,
            programId: expense.programId,
            incurredAt: expense.incurredAt.toISOString(),
            resubmittedForApproval: true,
          },
        },
      });
      return expense;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      expense: {
        id: updated.id,
        description: updated.description,
        amountMinor: updated.amountMinor.toString(),
        currency: updated.currency,
        category: updated.category,
        budgetId: updated.budgetId,
        campaignId: updated.campaignId,
        programId: updated.programId,
        incurredAt: updated.incurredAt.toISOString(),
        createdAt: updated.createdAt.toISOString(),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "EXPENSE_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["EXPENSE_NOT_EDITABLE", "EXPENSE_OWNER_REQUIRED", "BUDGET_CURRENCY_MISMATCH", "EXPENSE_OUTSIDE_BUDGET_PERIOD", "EXPENSE_SCOPE_BUDGET_MISMATCH"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && ["BUDGET_NOT_FOUND", "EXPENSE_SCOPE_NOT_FOUND"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 404 });
    return fail(error);
  }
}
