import { randomUUID } from "node:crypto";
import { Currency, DonationChannel, DonationIntentPurpose, DonationStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const PAGE_SIZE = 20;
const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((value) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((value) => value > 0n, "AMOUNT_MUST_BE_POSITIVE");
const createSchema = z.object({
  donorId: z.string().min(1).max(64).nullable().optional(),
  campaignId: z.string().min(1).max(64).nullable().optional(),
  amount,
  currency: z.nativeEnum(Currency),
  purpose: z.nativeEnum(DonationIntentPurpose).optional(),
  channel: z.nativeEnum(DonationChannel),
}).refine(value => {
  if (value.campaignId && value.purpose === DonationIntentPurpose.INDIVIDUAL_SPONSORSHIP) return false;
  if (value.campaignId && value.purpose && ![DonationIntentPurpose.CAMPAIGN, DonationIntentPurpose.PROGRAM_SPONSORSHIP].includes(value.purpose)) return false;
  return !(!value.campaignId && [DonationIntentPurpose.CAMPAIGN, DonationIntentPurpose.PROGRAM_SPONSORSHIP].includes(value.purpose as DonationIntentPurpose));
}, {
  message: "PURPOSE_CAMPAIGN_MISMATCH", path: ["campaignId"],
});
function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return NextResponse.json({ error: "RELATED_RECORD_NOT_FOUND" }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}
const serialize = (donation: {
  id: string; receiptNumber: string; finalReceiptNumber: string | null; receiptIssuedAt: Date | null;
  amountMinor: bigint; currency: Currency; purpose: DonationIntentPurpose; channel: DonationChannel; status: DonationStatus;
  createdAt: Date; validatedAt: Date | null; donor: { id: string; name: string } | null;
  campaign: { id: string; title: string } | null;
}) => ({ ...donation, amountMinor: donation.amountMinor.toString() });

export async function GET(request: Request) {
  try {
    const actor = await requirePermission("donations:read");
    const params = new URL(request.url).searchParams;
    const requestedPage = Number(params.get("page") ?? "1");
    const status = params.get("status");
    const currency = params.get("currency");
    const channel = params.get("channel");
    const query = (params.get("q") ?? "").trim().slice(0, 100);
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) return NextResponse.json({ error: "INVALID_PAGE" }, { status: 400 });
    if (status && !Object.values(DonationStatus).includes(status as DonationStatus)) return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
    if (currency && !Object.values(Currency).includes(currency as Currency)) return NextResponse.json({ error: "INVALID_CURRENCY" }, { status: 400 });
    if (channel && !Object.values(DonationChannel).includes(channel as DonationChannel)) return NextResponse.json({ error: "INVALID_CHANNEL" }, { status: 400 });
    const where: Prisma.DonationWhereInput = {
      ...(status ? { status: status as DonationStatus } : {}),
      ...(currency ? { currency: currency as Currency } : {}),
      ...(channel ? { channel: channel as DonationChannel } : {}),
      ...(query ? { OR: [
        { receiptNumber: { contains: query, mode: "insensitive" } },
        { finalReceiptNumber: { contains: query, mode: "insensitive" } },
        { donor: { is: { name: { contains: query, mode: "insensitive" } } } },
        { campaign: { is: { title: { contains: query, mode: "insensitive" } } } },
      ] } : {}),
    };
    const total = await prisma.donation.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const rows = await prisma.donation.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      include: { donor: { select: { id: true, name: true } }, campaign: { select: { id: true, title: true } } },
    });
    return NextResponse.json({
      donations: rows.map(serialize), page, pageSize: PAGE_SIZE, total, totalPages,
      permissions: { canCreate: actor.role === "ADMIN" || actor.role === "COLLECTOR", canValidate: actor.role === "ADMIN" || actor.role === "TREASURER" },
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("donations:create");
    const input = createSchema.parse(await parseJsonBody(request));
    const receiptNumber = `SOATY-TMP-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
    const donation = await prisma.$transaction(async (tx) => {
      if (input.campaignId) {
        const campaign = await tx.campaign.findUnique({ where: { id: input.campaignId }, select: { active: true, status: true, targetCurrency: true } });
        if (!campaign || !campaign.active || campaign.status !== "PUBLISHED") throw new Error("CAMPAIGN_UNAVAILABLE");
        if (campaign.targetCurrency !== input.currency) throw new Error("CURRENCY_MISMATCH");
      }
      const created = await tx.donation.create({
        data: { receiptNumber, donorId: input.donorId ?? null, campaignId: input.campaignId ?? null,
          amountMinor: input.amount, currency: input.currency,
          purpose: input.purpose ?? (input.campaignId ? DonationIntentPurpose.CAMPAIGN : DonationIntentPurpose.GENERAL),
          channel: input.channel, status: DonationStatus.PENDING, recordedById: actor.id },
        include: { donor: { select: { id: true, name: true } }, campaign: { select: { id: true, title: true } } },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "Donation", entityId: created.id, donationId: created.id, actorId: actor.id,
          after: { receiptNumber, amountMinor: created.amountMinor.toString(), currency: created.currency, purpose: created.purpose, channel: created.channel, status: created.status } },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ donation: serialize(donation) }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "CAMPAIGN_UNAVAILABLE") return NextResponse.json({ error: "CAMPAIGN_UNAVAILABLE" }, { status: 409 });
    if (error instanceof Error && error.message === "CURRENCY_MISMATCH") return NextResponse.json({ error: "CURRENCY_MISMATCH" }, { status: 400 });
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("donations:validate");
    const input = z.object({ id: z.string().min(1).max(64), action: z.literal("VALIDATE") }).parse(await parseJsonBody(request));
    const donation = await prisma.$transaction(async (tx) => {
      const before = await tx.donation.findUnique({ where: { id: input.id } });
      if (!before) return null;
      if (before.status !== DonationStatus.PENDING) throw new Error("DONATION_NOT_PENDING");
      const validatedAt = new Date();
      const finalReceiptNumber = `SOATY-${validatedAt.toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
      const updated = await tx.donation.update({
        where: { id: input.id },
        data: { status: DonationStatus.VALIDATED, validatedAt, finalReceiptNumber, receiptIssuedAt: validatedAt },
        include: { donor: { select: { id: true, name: true } }, campaign: { select: { id: true, title: true } } },
      });
      await tx.auditLog.create({
        data: { action: "VALIDATE", entityType: "Donation", entityId: updated.id, donationId: updated.id, actorId: actor.id,
          before: { status: before.status, validatedAt: before.validatedAt },
          after: { status: updated.status, validatedAt: updated.validatedAt, finalReceiptNumber, receiptIssuedAt: updated.receiptIssuedAt } },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!donation) return NextResponse.json({ error: "DONATION_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ donation: serialize(donation) });
  } catch (error) {
    if (error instanceof Error && error.message === "DONATION_NOT_PENDING") return NextResponse.json({ error: "DONATION_NOT_PENDING" }, { status: 409 });
    return fail(error);
  }
}
