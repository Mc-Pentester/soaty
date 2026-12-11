import { Prisma, TreasuryAccountType } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { getTreasuryAccountBalanceAt } from "@/lib/treasury-balance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform(value => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
});
const schema = z.object({
  accountId: z.string().min(1).max(64),
  countedAt: z.string().datetime({ offset: true }),
  countedBalance: amount,
  reason: z.string().trim().min(3).max(500),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "TREASURY_CONCURRENT_UPDATE" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const counts = await prisma.treasuryCashCount.findMany({
      take: 100,
      orderBy: [{ countedAt: "desc" }, { createdAt: "desc" }],
      include: {
        account: { select: { id: true, name: true, type: true, currency: true } },
        recordedBy: { select: { id: true, name: true } },
        resolution: { include: { reviewedBy: { select: { id: true, name: true } }, adjustment: { select: { id: true, reference: true, direction: true, amountMinor: true, occurredAt: true } } } },
      },
    });
    return NextResponse.json({
      counts: counts.map(count => ({
        ...count,
        expectedBalanceMinor: count.expectedBalanceMinor.toString(),
        countedBalanceMinor: count.countedBalanceMinor.toString(),
        differenceMinor: count.differenceMinor.toString(),
        countedAt: count.countedAt.toISOString(),
        createdAt: count.createdAt.toISOString(),
        resolution: count.resolution ? {
          ...count.resolution,
          adjustment: count.resolution.adjustment ? { ...count.resolution.adjustment, amountMinor: count.resolution.adjustment.amountMinor.toString(), occurredAt: count.resolution.adjustment.occurredAt.toISOString() } : null,
          reviewedAt: count.resolution.reviewedAt.toISOString(), createdAt: count.resolution.createdAt.toISOString(),
        } : null,
      })),
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = schema.parse(await parseJsonBody(request));
    const countedAt = new Date(input.countedAt);
    if (countedAt > new Date()) return NextResponse.json({ error: "COUNT_DATE_IN_FUTURE" }, { status: 400 });

    const count = await prisma.$transaction(async tx => {
      const account = await tx.treasuryAccount.findUnique({
        where: { id: input.accountId },
        select: { id: true, name: true, type: true, currency: true, active: true, createdAt: true },
      });
      if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (account.type === TreasuryAccountType.BANK) throw new Error("BANK_ACCOUNT_USES_STATEMENT_RECONCILIATION");
      if (!account.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      if (countedAt < account.createdAt) throw new Error("COUNT_BEFORE_ACCOUNT_CREATION");

      const previous = await tx.treasuryCashCount.findFirst({
        where: { accountId: account.id },
        orderBy: [{ countedAt: "desc" }, { createdAt: "desc" }],
        select: { countedAt: true },
      });
      if (previous && countedAt <= previous.countedAt) throw new Error("COUNT_DATE_NOT_AFTER_PREVIOUS");

      const expectedBalanceMinor = await getTreasuryAccountBalanceAt(tx, account.id, countedAt);
      const differenceMinor = input.countedBalance - expectedBalanceMinor;
      const created = await tx.treasuryCashCount.create({
        data: {
          accountId: account.id,
          countedAt,
          expectedBalanceMinor,
          countedBalanceMinor: input.countedBalance,
          differenceMinor,
          reason: input.reason,
          recordedById: actor.id,
        },
        include: { account: { select: { id: true, name: true, type: true, currency: true } } },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entityType: "TreasuryCashCount",
          entityId: created.id,
          actorId: actor.id,
          reason: input.reason,
          after: {
            accountId: account.id,
            accountName: account.name,
            currency: account.currency,
            countedAt: countedAt.toISOString(),
            expectedBalanceMinor: expectedBalanceMinor.toString(),
            countedBalanceMinor: input.countedBalance.toString(),
            differenceMinor: differenceMinor.toString(),
          },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      count: {
        ...count,
        expectedBalanceMinor: count.expectedBalanceMinor.toString(),
        countedBalanceMinor: count.countedBalanceMinor.toString(),
        differenceMinor: count.differenceMinor.toString(),
        countedAt: count.countedAt.toISOString(),
      },
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["BANK_ACCOUNT_USES_STATEMENT_RECONCILIATION", "TREASURY_ACCOUNT_INACTIVE", "COUNT_BEFORE_ACCOUNT_CREATION", "COUNT_DATE_NOT_AFTER_PREVIOUS"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
