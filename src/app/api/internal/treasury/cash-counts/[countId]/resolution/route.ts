import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { requiredCashCountAdjustment } from "@/lib/treasury-cash-count-resolution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  explanation: z.string().trim().min(10).max(1000),
  adjustmentReference: z.string().trim().min(1).max(100).optional(),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "TREASURY_CONCURRENT_UPDATE" }, { status: 409 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "CASH_COUNT_ALREADY_RESOLVED" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function POST(request: Request, context: { params: Promise<{ countId: string }> }) {
  try {
    const actor = await requirePermission("treasury:manage");
    const { countId } = await context.params;
    const input = schema.parse(await parseJsonBody(request));

    const resolution = await prisma.$transaction(async tx => {
      const count = await tx.treasuryCashCount.findUnique({
        where: { id: countId },
        include: { account: { select: { id: true, name: true, currency: true } }, resolution: true },
      });
      if (!count) throw new Error("CASH_COUNT_NOT_FOUND");
      if (count.resolution) throw new Error("CASH_COUNT_ALREADY_RESOLVED");
      const required = requiredCashCountAdjustment(count.differenceMinor);
      if (!required) throw new Error("CASH_COUNT_HAS_NO_VARIANCE");

      let adjustmentId: string | null = null;
      let status: "EXPLAINED_NO_ADJUSTMENT" | "ADJUSTMENT_RECORDED" = "EXPLAINED_NO_ADJUSTMENT";
      if (input.adjustmentReference) {
        const matches = await tx.treasuryAdjustment.findMany({
          where: { accountId: count.accountId, reference: input.adjustmentReference },
          take: 2,
          select: { id: true, direction: true, amountMinor: true, occurredAt: true },
        });
        if (matches.length === 0) throw new Error("CASH_COUNT_ADJUSTMENT_NOT_FOUND");
        if (matches.length > 1) throw new Error("CASH_COUNT_ADJUSTMENT_REFERENCE_AMBIGUOUS");
        const adjustment = matches[0];
        if (adjustment.direction !== required.direction || adjustment.amountMinor !== required.amountMinor || adjustment.occurredAt < count.countedAt) {
          throw new Error("CASH_COUNT_ADJUSTMENT_MISMATCH");
        }
        adjustmentId = adjustment.id;
        status = "ADJUSTMENT_RECORDED";
      }

      const created = await tx.treasuryCashCountResolution.create({
        data: {
          cashCountId: count.id, status, explanation: input.explanation,
          adjustmentId, reviewedById: actor.id,
        },
        include: {
          reviewedBy: { select: { id: true, name: true } },
          adjustment: { select: { id: true, reference: true, direction: true, amountMinor: true, occurredAt: true } },
        },
      });
      await tx.auditLog.create({
        data: {
          action: "UPDATE", entityType: "TreasuryCashCount", entityId: count.id,
          actorId: actor.id, reason: input.explanation,
          before: { resolution: null },
          after: {
            resolutionId: created.id, status: created.status, explanation: created.explanation,
            adjustmentId: created.adjustmentId, adjustmentReference: created.adjustment?.reference ?? null,
            reviewedAt: created.reviewedAt.toISOString(),
          },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      resolution: {
        ...resolution,
        adjustment: resolution.adjustment ? {
          ...resolution.adjustment, amountMinor: resolution.adjustment.amountMinor.toString(),
          occurredAt: resolution.adjustment.occurredAt.toISOString(),
        } : null,
        reviewedAt: resolution.reviewedAt.toISOString(),
        createdAt: resolution.createdAt.toISOString(),
      },
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "CASH_COUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["CASH_COUNT_ALREADY_RESOLVED", "CASH_COUNT_HAS_NO_VARIANCE", "CASH_COUNT_ADJUSTMENT_NOT_FOUND", "CASH_COUNT_ADJUSTMENT_REFERENCE_AMBIGUOUS", "CASH_COUNT_ADJUSTMENT_MISMATCH"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
