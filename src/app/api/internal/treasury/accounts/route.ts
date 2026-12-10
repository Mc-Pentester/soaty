import { Currency, Prisma, TreasuryAccountType } from "@prisma/client";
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
});
const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  type: z.nativeEnum(TreasuryAccountType),
  currency: z.nativeEnum(Currency),
  openingBalance: amount,
  reason: z.string().trim().min(3).max(500),
});

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("treasury:read");
    const accounts = await prisma.treasuryAccount.findMany({
      orderBy: [{ active: "desc" }, { createdAt: "asc" }],
      take: 200,
      include: { adjustments: { orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }], take: 20 } },
    });
    const totals = accounts.length ? await prisma.treasuryAdjustment.groupBy({
      by: ["accountId", "direction"],
      where: { accountId: { in: accounts.map((account) => account.id) } },
      _sum: { amountMinor: true },
    }) : [];
    const [incoming, outgoing, allocations, payments] = accounts.length ? await Promise.all([
      prisma.treasuryTransfer.groupBy({ by: ["toAccountId"], where: { toAccountId: { in: accounts.map((account) => account.id) } }, _sum: { amountMinor: true } }),
      prisma.treasuryTransfer.groupBy({ by: ["fromAccountId"], where: { fromAccountId: { in: accounts.map((account) => account.id) } }, _sum: { amountMinor: true } }),
      prisma.treasuryDonationAllocation.groupBy({ by: ["accountId"], where: { accountId: { in: accounts.map((account) => account.id) } }, _sum: { amountMinor: true } }),
      prisma.treasuryExpensePayment.groupBy({ by: ["accountId"], where: { accountId: { in: accounts.map((account) => account.id) } }, _sum: { amountMinor: true } }),
    ]) : [[], [], [], []];
    const totalsByAccount = new Map<string, { increases: bigint; decreases: bigint; incoming: bigint; outgoing: bigint; allocations: bigint; payments: bigint }>();
    for (const row of totals) {
      const current = totalsByAccount.get(row.accountId) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
      if (row.direction === "INCREASE") current.increases = row._sum.amountMinor ?? 0n;
      else current.decreases = row._sum.amountMinor ?? 0n;
      totalsByAccount.set(row.accountId, current);
    }
    for (const row of incoming) {
      const current = totalsByAccount.get(row.toAccountId) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
      current.incoming = row._sum.amountMinor ?? 0n;
      totalsByAccount.set(row.toAccountId, current);
    }
    for (const row of outgoing) {
      const current = totalsByAccount.get(row.fromAccountId) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
      current.outgoing = row._sum.amountMinor ?? 0n;
      totalsByAccount.set(row.fromAccountId, current);
    }
    for (const row of allocations) {
      const current = totalsByAccount.get(row.accountId) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
      current.allocations = row._sum.amountMinor ?? 0n;
      totalsByAccount.set(row.accountId, current);
    }
    for (const row of payments) {
      const current = totalsByAccount.get(row.accountId) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
      current.payments = row._sum.amountMinor ?? 0n;
      totalsByAccount.set(row.accountId, current);
    }
    return NextResponse.json({
      accounts: accounts.map((account) => {
        const totals = totalsByAccount.get(account.id) ?? { increases: 0n, decreases: 0n, incoming: 0n, outgoing: 0n, allocations: 0n, payments: 0n };
        return {
          id: account.id, name: account.name, type: account.type, currency: account.currency,
          openingBalanceMinor: account.openingBalanceMinor.toString(),
          balanceMinor: (account.openingBalanceMinor + totals.increases - totals.decreases + totals.incoming - totals.outgoing + totals.allocations - totals.payments).toString(),
          active: account.active, createdAt: account.createdAt.toISOString(),
          recentAdjustments: account.adjustments.map((entry) => ({
            id: entry.id, direction: entry.direction, amountMinor: entry.amountMinor.toString(),
            occurredAt: entry.occurredAt.toISOString(), reason: entry.reason, reference: entry.reference,
          })),
        };
      }),
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = createSchema.parse(await parseJsonBody(request));
    const account = await prisma.$transaction(async (tx) => {
      const created = await tx.treasuryAccount.create({
        data: { name: input.name, type: input.type, currency: input.currency, openingBalanceMinor: input.openingBalance, createdById: actor.id },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "TreasuryAccount", entityId: created.id, actorId: actor.id, reason: input.reason,
          after: { name: created.name, type: created.type, currency: created.currency, openingBalanceMinor: created.openingBalanceMinor.toString() },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ account: { ...account, openingBalanceMinor: account.openingBalanceMinor.toString() } }, {
      status: 201, headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) { return fail(error); }
}
