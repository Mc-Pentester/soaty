import { Currency, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  fromAccountId: z.string().min(1).max(64),
  toAccountId: z.string().min(1).max(64),
  amount: z.string().regex(/^\\d{1,12}(?:\\.\\d{1,2})?$/).transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  }).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE"),
  occurredAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(500),
  reference: z.string().trim().max(100).optional(),
}).refine((value) => value.fromAccountId !== value.toAccountId, {
  message: "TRANSFER_ACCOUNTS_MUST_DIFFER", path: ["toAccountId"],
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "TREASURY_CONCURRENT_UPDATE", message: "Le solde a changé pendant le transfert. Rechargez puis réessayez." }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const transfers = await prisma.treasuryTransfer.findMany({
      take: 100, orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      include: { fromAccount: { select: { id: true, name: true, currency: true } }, toAccount: { select: { id: true, name: true, currency: true } } },
    });
    return NextResponse.json({
      transfers: transfers.map((transfer) => ({ ...transfer, amountMinor: transfer.amountMinor.toString(), occurredAt: transfer.occurredAt.toISOString(), createdAt: transfer.createdAt.toISOString() })),
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = schema.parse(await parseJsonBody(request));
    const transfer = await prisma.$transaction(async (tx) => {
      const [source, destination] = await Promise.all([
        tx.treasuryAccount.findUnique({ where: { id: input.fromAccountId }, select: { id: true, name: true, currency: true, active: true, openingBalanceMinor: true } }),
        tx.treasuryAccount.findUnique({ where: { id: input.toAccountId }, select: { id: true, name: true, currency: true, active: true } }),
      ]);
      if (!source || !destination) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (!source.active || !destination.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      if (source.currency !== destination.currency) throw new Error("TREASURY_CURRENCY_MISMATCH");

      const [adjustments, incoming, outgoing] = await Promise.all([
        tx.treasuryAdjustment.groupBy({ by: ["direction"], where: { accountId: source.id }, _sum: { amountMinor: true } }),
        tx.treasuryTransfer.aggregate({ where: { toAccountId: source.id }, _sum: { amountMinor: true } }),
        tx.treasuryTransfer.aggregate({ where: { fromAccountId: source.id }, _sum: { amountMinor: true } }),
      ]);
      const increases = adjustments.find((row) => row.direction === "INCREASE")?._sum.amountMinor ?? 0n;
      const decreases = adjustments.find((row) => row.direction === "DECREASE")?._sum.amountMinor ?? 0n;
      const balance = source.openingBalanceMinor + increases - decreases + (incoming._sum.amountMinor ?? 0n) - (outgoing._sum.amountMinor ?? 0n);
      if (input.amount > balance) throw new Error("INSUFFICIENT_TREASURY_BALANCE");

      const created = await tx.treasuryTransfer.create({
        data: {
          fromAccountId: source.id, toAccountId: destination.id, amountMinor: input.amount,
          occurredAt: new Date(input.occurredAt), reason: input.reason, reference: input.reference || null,
          recordedById: actor.id,
        },
        include: { fromAccount: { select: { id: true, name: true, currency: true } }, toAccount: { select: { id: true, name: true, currency: true } } },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "TreasuryTransfer", entityId: created.id, actorId: actor.id, reason: input.reason,
          after: { fromAccountId: source.id, fromAccountName: source.name, toAccountId: destination.id, toAccountName: destination.name, currency: source.currency, amountMinor: created.amountMinor.toString(), occurredAt: created.occurredAt.toISOString(), reference: created.reference },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ transfer: { ...transfer, amountMinor: transfer.amountMinor.toString(), occurredAt: transfer.occurredAt.toISOString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["TREASURY_ACCOUNT_INACTIVE", "TREASURY_CURRENCY_MISMATCH", "INSUFFICIENT_TREASURY_BALANCE"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
