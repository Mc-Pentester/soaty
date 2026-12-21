import { randomUUID } from "node:crypto";
import { Currency, DonationIntentPurpose, DonationLanguage, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { readLimitedBody } from "@/lib/read-limited-body";
import { enforceRateLimit, enforceRateLimitByIdentifier } from "@/lib/rate-limit";

export const runtime = "nodejs";

const amount = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).transform((value) => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((value) => value >= 100n && value <= 99999999999999n, "INVALID_AMOUNT");

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(30).optional().or(z.literal("")),
  amount,
  currency: z.nativeEnum(Currency),
  purpose: z.nativeEnum(DonationIntentPurpose).optional(),
  campaignId: z.string().min(1).max(64).optional().or(z.literal("")),
  message: z.string().trim().max(500).optional(),
  language: z.nativeEnum(DonationLanguage).default(DonationLanguage.FR),
  website: z.string().max(200).optional(),
}).refine((value) => Boolean(value.email || value.phone), {
  message: "CONTACT_REQUIRED",
  path: ["email"],
});

export async function POST(request: Request) {
  try {
    const rate = await enforceRateLimit(request, "public-donation-intent", 5, 15 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  } catch {
    return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
  }

  try {
    const body = await readLimitedBody(request, 8192);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const raw = JSON.parse(body);
    const input = schema.parse(raw);
    if (input.website) return NextResponse.json({ accepted: true }, { status: 202 });

    // The IP bucket limits bursts from one network. These independent keyed
    // buckets prevent rotating IPs to repeatedly target one donor contact.
    if (input.email) {
      const emailLimit = await enforceRateLimitByIdentifier(
        "public-donation-intent-email", input.email, 5, 60 * 60 * 1000,
      );
      if (!emailLimit.allowed) return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } },
      );
    }
    if (input.phone) {
      const normalizedPhone = input.phone.replace(/[^\d+]/g, "");
      const phoneLimit = await enforceRateLimitByIdentifier(
        "public-donation-intent-phone", normalizedPhone, 5, 60 * 60 * 1000,
      );
      if (!phoneLimit.allowed) return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) } },
      );
    }

    const campaignId = input.campaignId || null;
    const purpose = input.purpose ?? (campaignId ? DonationIntentPurpose.CAMPAIGN : DonationIntentPurpose.GENERAL);
    if ((purpose === DonationIntentPurpose.CAMPAIGN || purpose === DonationIntentPurpose.PROGRAM_SPONSORSHIP) !== Boolean(campaignId)) {
      return NextResponse.json({ error: "PURPOSE_CAMPAIGN_MISMATCH" }, { status: 400 });
    }
    const reference = `SOATY-INT-${randomUUID().replaceAll("-", "").toUpperCase()}`;
    const intent = await prisma.$transaction(async (tx) => {
      if (campaignId) {
        const now = new Date();
        const campaign = await tx.campaign.findFirst({
          where: { id: campaignId, status: "PUBLISHED", active: true, targetCurrency: input.currency,
            AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
          select: { id: true },
        });
        if (!campaign) throw new Error("CAMPAIGN_UNAVAILABLE");
      }
      const created = await tx.donationIntent.create({
        data: { reference, name: input.name, email: input.email || null, phone: input.phone || null,
          amountMinor: input.amount, currency: input.currency, purpose, campaignId, message: input.message || null, language: input.language },
        select: { id: true, reference: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "DonationIntent", entityId: created.id,
          after: { amountMinor: input.amount.toString(), currency: input.currency, purpose, campaignId, status: "OPEN" } },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ accepted: true, reference: intent.reference, receivedAt: intent.createdAt }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    if (error instanceof Error && error.message === "CAMPAIGN_UNAVAILABLE") return NextResponse.json({ error: "CAMPAIGN_UNAVAILABLE" }, { status: 409 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002" || error.code === "P2034") return NextResponse.json({ error: "REQUEST_CONFLICT" }, { status: 409 });
      return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
