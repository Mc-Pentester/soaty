import { DonationStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  donationId: z.string().min(1).max(64),
  accountId: z.string().min(1).max(64),
  amount: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  }).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE"),
  allocatedAt: z.string().datetime({ offset: true }),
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
    const [allocations, candidates] = await Promise.all([
      prisma.treasuryDonationAllocation.findMany({
        take: 100, orderBy: [{ allocatedAt: "desc" }, { createdAt: "desc" }],
        include: { donation: { select: { id: true, receiptNumber: true, finalReceiptNumber: true, currency: true } }, account: { select: { id: true, name: true, currency: true } } },
      }),
      prisma.donation.findMany({
        where: { status: DonationStatus.VALIDATED, validatedAt: { not: null } },
        take: 100, orderBy: [{ validatedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true, receiptNumber: true, finalReceiptNumber: true, amountMinor: true, currency: true, channel: true, createdAt: true,
          donor: { select: { name: true } }, campaign: { select: { title: true } },
          treasuryAllocations: { select: { amountMinor: true } },
        },
      }),
    ]);
    const unallocatedDonations = candidates.flatMap((donation) => {
      const allocatedMinor = donation.treasuryAllocations.reduce((sum, row) => sum + row.amountMinor, 0n);
      const remainingMinor = donation.amountMinor - allocatedMinor;
      if (remainingMinor <= 0n) return [];
      return [{
        id: donation.id, receiptNumber: donation.receiptNumber, finalReceiptNumber: donation.finalReceiptNumber,
        amountMinor: donation.amountMinor.toString(), allocatedMinor: allocatedMinor.toString(), remainingMinor: remainingMinor.toString(),
        currency: donation.currency, channel: donation.channel, createdAt: donation.createdAt.toISOString(),
        donor: donation.donor, campaign: donation.campaign,
      }];
    });
    return NextResponse.json({
      allocations: allocations.map((row) => ({ ...row, amountMinor: row.amountMinor.toString(), allocatedAt: row.allocatedAt.toISOString() })),
      unallocatedDonations, unallocatedLimit: 100,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("treasury:manage");
    const input = schema.parse(await parseJsonBody(request));
    const allocation = await prisma.$transaction(async (tx) => {
      const [donation, account, alreadyAllocated] = await Promise.all([
        tx.donation.findUnique({ where: { id: input.donationId }, select: { id: true, receiptNumber: true, finalReceiptNumber: true, amountMinor: true, currency: true, status: true, validatedAt: true } }),
        tx.treasuryAccount.findUnique({ where: { id: input.accountId }, select: { id: true, name: true, currency: true, active: true } }),
        tx.treasuryDonationAllocation.aggregate({ where: { donationId: input.donationId }, _sum: { amountMinor: true } }),
      ]);
      if (!donation) throw new Error("DONATION_NOT_FOUND");
      if (donation.status !== DonationStatus.VALIDATED || !donation.validatedAt) throw new Error("DONATION_NOT_VALIDATED");
      if (!account) throw new Error("TREASURY_ACCOUNT_NOT_FOUND");
      if (!account.active) throw new Error("TREASURY_ACCOUNT_INACTIVE");
      if (account.currency !== donation.currency) throw new Error("TREASURY_CURRENCY_MISMATCH");
      const remaining = donation.amountMinor - (alreadyAllocated._sum.amountMinor ?? 0n);
      if (input.amount > remaining) throw new Error("DONATION_ALLOCATION_EXCEEDS_REMAINING");
      const created = await tx.treasuryDonationAllocation.create({
        data: { donationId: donation.id, accountId: account.id, amountMinor: input.amount, allocatedAt: new Date(input.allocatedAt), reason: input.reason, recordedById: actor.id },
        include: { donation: { select: { id: true, receiptNumber: true, finalReceiptNumber: true, currency: true } }, account: { select: { id: true, name: true, currency: true } } },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "TreasuryDonationAllocation", entityId: created.id, actorId: actor.id, reason: input.reason,
          after: { donationId: donation.id, receiptNumber: donation.finalReceiptNumber ?? donation.receiptNumber, accountId: account.id, accountName: account.name, amountMinor: created.amountMinor.toString(), currency: donation.currency, allocatedAt: created.allocatedAt.toISOString() } },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ allocation: { ...allocation, amountMinor: allocation.amountMinor.toString(), allocatedAt: allocation.allocatedAt.toISOString() } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "DONATION_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["DONATION_NOT_VALIDATED", "TREASURY_ACCOUNT_INACTIVE", "TREASURY_CURRENCY_MISMATCH", "DONATION_ALLOCATION_EXCEEDS_REMAINING"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "TREASURY_ACCOUNT_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    return fail(error);
  }
}
