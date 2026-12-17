import { ExpenseApprovalStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { isBudgetLimitExceeded } from "@/lib/budget-control";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z.object({
  expenseId: z.string().min(1).max(64),
  decision: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
  reason: z.string().trim().min(3).max(500),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "BUDGET_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("expenses:approve");
    const approvals = await prisma.expenseApproval.findMany({
      where: { status: ExpenseApprovalStatus.PENDING },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
      include: {
        submittedBy: { select: { id: true, name: true } },
        expense: {
          select: {
            id: true, description: true, amountMinor: true, currency: true,
            category: true, incurredAt: true, createdAt: true,
            campaign: { select: { id: true, title: true } },
            program: { select: { id: true, title: true } },
            documents: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
            budget: { select: { id: true, name: true, amountMinor: true, currency: true } },
            auditEntries: { where: { action: "CREATE" }, orderBy: { createdAt: "asc" }, take: 1, select: { reason: true } },
          },
        },
      },
    });
    return NextResponse.json({
      approvals: approvals.map(({ expense, ...approval }) => ({
        ...approval,
        expense: {
          ...expense,
          amountMinor: expense.amountMinor.toString(),
          budget: expense.budget ? {
            ...expense.budget,
            amountMinor: expense.budget.amountMinor.toString(),
          } : null,
          requestReason: expense.auditEntries[0]?.reason ?? null,
        },
      })),
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("expenses:approve");
    const input = decisionSchema.parse(await parseJsonBody(request));
    const result = await prisma.$transaction(async (tx) => {
      const approval = await tx.expenseApproval.findUnique({
        where: { expenseId: input.expenseId },
        include: { expense: { select: { id: true, amountMinor: true, currency: true, budgetId: true, campaignId: true, programId: true, campaign: { select: { id: true, title: true } }, program: { select: { id: true, title: true } }, documents: { select: { id: true }, take: 1 } } } },
      });
      if (!approval) throw new Error("APPROVAL_NOT_FOUND");
      if (approval.status !== ExpenseApprovalStatus.PENDING) throw new Error("APPROVAL_ALREADY_DECIDED");
      if (approval.submittedById === actor.id) throw new Error("SELF_APPROVAL_FORBIDDEN");
      if (input.decision === "APPROVE" && approval.expense.documents.length === 0) throw new Error("EXPENSE_DOCUMENT_REQUIRED");

      if (input.decision === "APPROVE" && approval.expense.budgetId) {
        const budgetId = approval.expense.budgetId;
        // Serialize every approval consuming this envelope. This prevents two approvers
        // from both observing the same available balance and overspending it.
        const locked = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT "id" FROM "Budget" WHERE "id" = ${budgetId} FOR UPDATE
        `);
        if (locked.length === 0) throw new Error("BUDGET_NOT_FOUND");

        const budget = await tx.budget.findUnique({ where: { id: budgetId }, select: { amountMinor: true, currency: true } });
        if (!budget) throw new Error("BUDGET_NOT_FOUND");
        if (budget.currency !== approval.expense.currency) throw new Error("BUDGET_CURRENCY_MISMATCH");

        const committed = await tx.expense.aggregate({
          where: {
            budgetId,
            id: { not: approval.expense.id },
            approval: { is: { status: { in: [ExpenseApprovalStatus.PENDING, ExpenseApprovalStatus.CHANGES_REQUESTED, ExpenseApprovalStatus.APPROVED] } } },
          },
          _sum: { amountMinor: true },
        });
        const committedMinor = committed._sum.amountMinor ?? 0n;
        if (isBudgetLimitExceeded(budget.amountMinor, committedMinor, approval.expense.amountMinor)) throw new Error("BUDGET_LIMIT_EXCEEDED");
      }

      const status = input.decision === "APPROVE" ? ExpenseApprovalStatus.APPROVED : input.decision === "REQUEST_CHANGES" ? ExpenseApprovalStatus.CHANGES_REQUESTED : ExpenseApprovalStatus.REJECTED;
      const decidedAt = new Date();
      // Compare-and-set the state so a second approver cannot overwrite a
      // decision made after the initial read, even if transaction isolation changes.
      const claimed = await tx.expenseApproval.updateMany({
        where: { id: approval.id, status: ExpenseApprovalStatus.PENDING },
        data: { status, decidedById: actor.id, decisionReason: input.reason, decidedAt },
      });
      if (claimed.count !== 1) throw new Error("APPROVAL_ALREADY_DECIDED");

      const updated = await tx.expenseApproval.findUniqueOrThrow({
        where: { id: approval.id },
      });
      await tx.auditLog.create({
        data: {
          action: input.decision === "APPROVE" ? "VALIDATE" : input.decision === "REQUEST_CHANGES" ? "UPDATE" : "CANCEL",
          entityType: "ExpenseApproval", entityId: approval.expenseId, expenseId: approval.expenseId,
          actorId: actor.id, reason: input.reason,
          before: { status: approval.status },
          after: { status, decidedById: actor.id, decidedAt: decidedAt.toISOString(), amountMinor: approval.expense.amountMinor.toString(), currency: approval.expense.currency, budgetId: approval.expense.budgetId, campaignId: approval.expense.campaignId, programId: approval.expense.programId },
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ approval: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "APPROVAL_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && error.message === "APPROVAL_ALREADY_DECIDED") return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "SELF_APPROVAL_FORBIDDEN") return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof Error && error.message === "EXPENSE_DOCUMENT_REQUIRED") return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && ["BUDGET_LIMIT_EXCEEDED", "BUDGET_CURRENCY_MISMATCH", "BUDGET_NOT_FOUND"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
