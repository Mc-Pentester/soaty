import { RecurringDonationStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Error && error.message === "COMMITMENT_CANCELLED") return NextResponse.json({ error: "COMMITMENT_CANCELLED" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("recurring-donations:read");
    const rows = await prisma.recurringDonation.findMany({
      orderBy: [{ status: "asc" }, { nextDueAt: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: { campaign: { select: { id: true, title: true } } },
    });
    return NextResponse.json({
      commitments: rows.map(row => ({ ...row, amountMinor: row.amountMinor.toString() })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("recurring-donations:manage");
    const input = z.object({
      id: z.string().min(1).max(64),
      status: z.enum(["ACTIVE", "PAUSED", "CANCELLED"]),
    }).parse(await parseJsonBody(request));

    const result = await prisma.$transaction(async tx => {
      const before = await tx.recurringDonation.findUnique({ where: { id: input.id } });
      if (!before) return null;
      if (before.status === RecurringDonationStatus.CANCELLED) throw new Error("COMMITMENT_CANCELLED");
      const now = new Date();
      const changed = await tx.recurringDonation.updateMany({
        where: { id: input.id, status: { not: RecurringDonationStatus.CANCELLED } },
        data: {
          status: input.status,
          pausedAt: input.status === "PAUSED" ? now : null,
          cancelledAt: input.status === "CANCELLED" ? now : null,
        },
      });
      if (changed.count !== 1) throw new Error("COMMITMENT_CANCELLED");
      const updated = await tx.recurringDonation.findUniqueOrThrow({ where: { id: input.id } });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "RecurringDonation", entityId: updated.id, actorId: actor.id,
          before: { status: before.status }, after: { status: updated.status } },
      });
      return updated;
    });

    if (!result) return NextResponse.json({ error: "COMMITMENT_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ commitment: { ...result, amountMinor: result.amountMinor.toString() } });
  } catch (error) { return fail(error); }
}
