import { ExpenseApprovalStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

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
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "EXPENSE_CONCURRENT_UPDATE" }, { status: 409 });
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
            documents: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
            budget: { select: { name: true } },
            auditEntries: { where: { action: "CREATE" }, orderBy: { createdAt: "asc" }, take: 1, select: { reason: true } },
          },
        },
      },
    });
    return NextResponse.json({
      approvals: approvals.map(({ expense, ...approval }) => ({
        ...approval,
        expense: { ...expense, amountMinor: expense.amountMinor.toString(), requestReason: expense.auditEntries[0]?.reason ?? null },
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
        include: { expense: { select: { id: true, amountMinor: true, currency: true, documents: { select: { id: true }, take: 1 } } } },
      });
      if (!approval) throw new Error("APPROVAL_NOT_FOUND");
      if (approval.status !== ExpenseApprovalStatus.PENDING) throw new Error("APPROVAL_ALREADY_DECIDED");
      if (approval.submittedById === actor.id) throw new Error("SELF_APPROVAL_FORBIDDEN");
      if (input.decision === "APPROVE" && approval.expense.documents.length === 0) throw new Error("EXPENSE_DOCUMENT_REQUIRED");

      const status = input.decision === "APPROVE" ? ExpenseApprovalStatus.APPROVED : input.decision === "REQUEST_CHANGES" ? ExpenseApprovalStatus.CHANGES_REQUESTED : ExpenseApprovalStatus.REJECTED;
      const decidedAt = new Date();
      const updated = await tx.expenseApproval.update({
        where: { id: approval.id },
        data: { status, decidedById: actor.id, decisionReason: input.reason, decidedAt },
      });
      await tx.auditLog.create({
        data: {
          action: input.decision === "APPROVE" ? "VALIDATE" : input.decision === "REQUEST_CHANGES" ? "UPDATE" : "CANCEL",
          entityType: "ExpenseApproval", entityId: approval.expenseId, expenseId: approval.expenseId,
          actorId: actor.id, reason: input.reason,
          before: { status: approval.status },
          after: { status, decidedById: actor.id, decidedAt: decidedAt.toISOString(), amountMinor: approval.expense.amountMinor.toString(), currency: approval.expense.currency },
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
    return fail(error);
  }
}
