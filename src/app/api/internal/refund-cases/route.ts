import { Prisma, RefundCaseStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const updateSchema = z.object({
  status: z.nativeEnum(RefundCaseStatus),
  notes: z.string().trim().min(3).max(1000),
  decisionReason: z.string().trim().min(3).max(500).optional(),
  providerRefundReference: z.string().trim().min(1).max(120).optional(),
  proofReference: z.string().trim().min(1).max(500).optional(),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  }
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

function serialize(row: {
  id: string; paymentAttemptId: string; duplicateOfAttemptId: string; providerTransactionId: string;
  amountMinor: bigint; currency: string; status: RefundCaseStatus; reason: string; assignedToId: string | null;
  decisionReason: string | null; providerRefundReference: string | null; proofReference: string | null;
  resolutionNotes: string | null; reviewedById: string | null; approvedAt: Date | null; submittedAt: Date | null;
  resolvedAt: Date | null; createdAt: Date; paymentAttempt: { reference: string; paymentMethod: string; donationIntent: { name: string; email: string | null } };
}) {
  return { ...row, amountMinor: row.amountMinor.toString(), createdAt: row.createdAt.toISOString(),
    approvedAt: row.approvedAt?.toISOString() ?? null, submittedAt: row.submittedAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null };
}

export async function GET() {
  try {
    await requirePermission("refund-cases:read");
    const rows = await prisma.refundCase.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      take: 100,
      include: { paymentAttempt: { select: { reference: true, paymentMethod: true, donationIntent: { select: { name: true, email: true } } } } },
    });
    return NextResponse.json({ cases: rows.map(serialize) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("refund-cases:manage");
    const input = updateSchema.parse(await parseJsonBody(request));
    const id = new URL(request.url).searchParams.get("id");
    if (!id || id.length > 64) return NextResponse.json({ error: "INVALID_CASE_ID" }, { status: 400 });

    const updated = await prisma.$transaction(async (tx) => {
      const before = await tx.refundCase.findUnique({ where: { id }, include: {
        paymentAttempt: { select: { reference: true, paymentMethod: true, donationIntent: { select: { name: true, email: true } } } },
      } });
      if (!before) throw new Error("REFUND_CASE_NOT_FOUND");

      const allowed: Record<RefundCaseStatus, RefundCaseStatus[]> = {
        PENDING_REVIEW: [RefundCaseStatus.APPROVED, RefundCaseStatus.REJECTED],
        APPROVED: [RefundCaseStatus.SUBMITTED],
        SUBMITTED: [RefundCaseStatus.REFUNDED, RefundCaseStatus.FAILED],
        REFUNDED: [],
        REJECTED: [],
        FAILED: [RefundCaseStatus.APPROVED],
      };
      if (!allowed[before.status].includes(input.status)) throw new Error("INVALID_REFUND_TRANSITION");
      if ((input.status === RefundCaseStatus.APPROVED || input.status === RefundCaseStatus.REJECTED) && !input.decisionReason) {
        throw new Error("DECISION_REASON_REQUIRED");
      }
      const providerRefundReference = input.providerRefundReference ?? before.providerRefundReference;
      const proofReference = input.proofReference ?? before.proofReference;
      if ((input.status === RefundCaseStatus.SUBMITTED || input.status === RefundCaseStatus.REFUNDED) && !providerRefundReference) {
        throw new Error("PROVIDER_REFUND_REFERENCE_REQUIRED");
      }
      if (input.status === RefundCaseStatus.REFUNDED && !proofReference) throw new Error("REFUND_PROOF_REQUIRED");

      const now = new Date();
      const changed = await tx.refundCase.updateMany({
        where: { id, status: before.status },
        data: {
          status: input.status,
          decisionReason: input.decisionReason ?? before.decisionReason,
          providerRefundReference: input.status === RefundCaseStatus.APPROVED && before.status === RefundCaseStatus.FAILED ? null : providerRefundReference,
          proofReference: input.status === RefundCaseStatus.APPROVED && before.status === RefundCaseStatus.FAILED ? null : proofReference,
          resolutionNotes: input.notes,
          reviewedById: actor.id,
          assignedToId: before.assignedToId ?? actor.id,
          ...(input.status === RefundCaseStatus.APPROVED ? { approvedAt: now, submittedAt: null, resolvedAt: null } : {}),
          ...(input.status === RefundCaseStatus.SUBMITTED ? { submittedAt: now } : {}),
          ...(input.status === RefundCaseStatus.REFUNDED || input.status === RefundCaseStatus.REJECTED ? { resolvedAt: now } : {}),
        },
      });
      if (changed.count !== 1) throw new Error("REFUND_CASE_CONCURRENT_UPDATE");
      const after = await tx.refundCase.findUniqueOrThrow({ where: { id }, include: {
        paymentAttempt: { select: { reference: true, paymentMethod: true, donationIntent: { select: { name: true, email: true } } } },
      } });
      await tx.auditLog.create({
        data: {
          action: "UPDATE", entityType: "RefundCase", entityId: id, actorId: actor.id,
          reason: input.notes,
          after: { status: after.status, decisionReason: after.decisionReason,
            providerRefundReference: after.providerRefundReference, proofReference: after.proofReference,
            reviewedById: actor.id, assignedToId: after.assignedToId },
          before: { status: before.status, providerRefundReference: before.providerRefundReference,
            proofReference: before.proofReference },
        },
      });
      return after;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ refundCase: serialize(updated) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "REFUND_CASE_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2002") return NextResponse.json({ error: "REFUND_REFERENCE_ALREADY_USED" }, { status: 409 });
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2034") return NextResponse.json({ error: "REFUND_CASE_CONCURRENT_UPDATE" }, { status: 409 });
    if (error instanceof Error && ["INVALID_REFUND_TRANSITION", "DECISION_REASON_REQUIRED", "PROVIDER_REFUND_REFERENCE_REQUIRED", "REFUND_PROOF_REQUIRED", "REFUND_CASE_CONCURRENT_UPDATE"].includes(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return fail(error);
  }
}
