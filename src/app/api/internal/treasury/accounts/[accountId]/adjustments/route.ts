import { Prisma, TreasuryAdjustmentDirection } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { calculateTreasuryBalanceMinor } from "@/lib/treasury-balance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  direction: z.nativeEnum(TreasuryAdjustmentDirection),
  amount: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  }).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE"),
  occurredAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(500),
  reference: z.string().trim().max(100).optional(),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return NextResponse.json({ error: "TREASURY_CONCURRENT_UPDATE", message: "Le solde a changé pendant l'opération. Rechargez puis réessayez." }, { status: 409 });
  }
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function POST(request: Request, context: { params: Promise<{ accountId: string }> }) {
  try {
    const actor = await requirePermission("treasury:manage");
    const { accountId } = await context.params;
    const input = schema.parse(await parseJsonBody(request));
    const adjustment = await prisma.$transaction(async (tx) => {
      const account = await tx.treasuryAccount.findUnique({ where: { id: accountId }, select: { id: true, name: true, currency: true, active: true } });
      if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (!account.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      const [totals, incoming, outgoing, balanceAccount] = await Promise.all([
        tx.treasuryAdjustment.groupBy({
          by: ["direction"], where: { accountId }, _sum: { amountMinor: true },
        }),
        tx.treasuryTransfer.aggregate({
          where: { toAccountId: accountId }, _sum: { amountMinor: true },
        }),
        tx.treasuryTransfer.aggregate({
          where: { fromAccountId: accountId }, _sum: { amountMinor: true },
        }),
        tx.treasuryAccount.findUniqueOrThrow({
          where: { id: accountId }, select: { openingBalanceMinor: true },
        }),
      ]);
      const increases = totals.find((row) => row.direction === "INCREASE")?._sum.amountMinor ?? 0n;
      const decreases = totals.find((row) => row.direction === "DECREASE")?._sum.amountMinor ?? 0n;
      const currentBalance = calculateTreasuryBalanceMinor({
        openingBalanceMinor: balanceAccount.openingBalanceMinor,
        adjustmentIncreasesMinor: increases,
        adjustmentDecreasesMinor: decreases,
        transfersIncomingMinor: incoming._sum.amountMinor ?? 0n,
        transfersOutgoingMinor: outgoing._sum.amountMinor ?? 0n,
      });
      if (input.direction === "DECREASE" && input.amount > currentBalance) {
        throw new Error("INSUFFICIENT_TREASURY_BALANCE");
      }
      const created = await tx.treasuryAdjustment.create({
        data: {
          accountId, direction: input.direction, amountMinor: input.amount,
          occurredAt: new Date(input.occurredAt), reason: input.reason,
          reference: input.reference || null, recordedById: actor.id,
        },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "TreasuryAdjustment", entityId: created.id, actorId: actor.id, reason: input.reason,
          after: { accountId, accountName: account.name, currency: account.currency, direction: created.direction, amountMinor: created.amountMinor.toString(), occurredAt: created.occurredAt.toISOString(), reference: created.reference },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ adjustment: { ...adjustment, amountMinor: adjustment.amountMinor.toString(), occurredAt: adjustment.occurredAt.toISOString() } }, {
      status: 201, headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_INACTIVE") return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "INSUFFICIENT_TREASURY_BALANCE") return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
