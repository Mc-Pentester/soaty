import { DonationIntentStatus } from "@prisma/client";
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
  if (error instanceof Error && error.message === "INTENT_ALREADY_PAID") return NextResponse.json({ error: "INTENT_ALREADY_PAID" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    await requirePermission("donation-intents:read");
    const params = new URL(request.url).searchParams;
    const status = params.get("status");
    if (status && !Object.values(DonationIntentStatus).includes(status as DonationIntentStatus)) {
      return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
    }
    const rows = await prisma.donationIntent.findMany({
      where: status ? { status: status as DonationIntentStatus } : {},
      orderBy: { createdAt: "desc" }, take: 100,
      include: { campaign: { select: { id: true, title: true } } },
    });
    return NextResponse.json({ intents: rows.map(row => ({ ...row, amountMinor: row.amountMinor.toString() })) });
  } catch (error) { return fail(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("donation-intents:manage");
    const input = z.object({ id: z.string().min(1).max(64), status: z.enum(["OPEN", "CONTACTED", "CLOSED"]) }).parse(await parseJsonBody(request));
    const result = await prisma.$transaction(async tx => {
      const before = await tx.donationIntent.findUnique({ where: { id: input.id } });
      if (!before) return null;
      if (before.status === DonationIntentStatus.PAID) throw new Error("INTENT_ALREADY_PAID");
      const changed = await tx.donationIntent.updateMany({ where: { id: input.id, status: { not: DonationIntentStatus.PAID } }, data: { status: input.status } });
      if (changed.count !== 1) throw new Error("INTENT_ALREADY_PAID");
      const updated = await tx.donationIntent.findUniqueOrThrow({ where: { id: input.id } });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "DonationIntent", entityId: updated.id, actorId: actor.id,
          before: { status: before.status }, after: { status: updated.status } },
      });
      return updated;
    });
    if (!result) return NextResponse.json({ error: "INTENT_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ intent: { ...result, amountMinor: result.amountMinor.toString() } });
  } catch (error) { return fail(error); }
}
