import { randomUUID } from "node:crypto";
import { Currency, DonationLanguage, Prisma, RecurringFrequency, RecurringPurpose } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { readLimitedBody } from "@/lib/read-limited-body";
import { enforceRateLimit, enforceRateLimitByIdentifier } from "@/lib/rate-limit";

export const runtime = "nodejs";

const amount = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).transform(value => {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine(value => value >= 100n && value <= 99999999999999n, "INVALID_AMOUNT");

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(30).optional().or(z.literal("")),
  amount,
  currency: z.nativeEnum(Currency),
  frequency: z.nativeEnum(RecurringFrequency),
  purpose: z.nativeEnum(RecurringPurpose),
  campaignId: z.string().min(1).max(64).optional().or(z.literal("")),
  language: z.nativeEnum(DonationLanguage).default(DonationLanguage.FR),
  consent: z.literal(true),
  website: z.string().max(200).optional(),
}).refine(value => Boolean(value.email || value.phone), {
  message: "CONTACT_REQUIRED", path: ["email"],
}).refine(value => value.purpose !== RecurringPurpose.PROGRAM_SPONSORSHIP || Boolean(value.campaignId), {
  message: "PROGRAM_REQUIRED", path: ["campaignId"],
}).refine(value => value.purpose === RecurringPurpose.PROGRAM_SPONSORSHIP || !value.campaignId, {
  message: "PURPOSE_MUST_NOT_SELECT_PROGRAM", path: ["campaignId"],
});

export async function POST(request: Request) {
  try {
    const rate = await enforceRateLimit(request, "public-recurring-donation", 3, 15 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  } catch {
    return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
  }

  try {
    const body = await readLimitedBody(request, 8192);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    if (input.website) return NextResponse.json({ accepted: true }, { status: 202 });

    if (input.email) {
      const limited = await enforceRateLimitByIdentifier("public-recurring-donation-email", input.email, 3, 60 * 60 * 1000);
      if (!limited.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } });
    }
    if (input.phone) {
      const normalized = input.phone.replace(/[^\d+]/g, "");
      const limited = await enforceRateLimitByIdentifier("public-recurring-donation-phone", normalized, 3, 60 * 60 * 1000);
      if (!limited.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } });
    }

    const campaignId = input.campaignId || null;
    const reference = "SOATY-REC-" + randomUUID().replaceAll("-", "").toUpperCase();
    const now = new Date();
    const recurring = await prisma.$transaction(async tx => {
      if (campaignId) {
        const campaign = await tx.campaign.findFirst({
          where: { id: campaignId, status: "PUBLISHED", active: true, targetCurrency: input.currency,
            AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
          select: { id: true },
        });
        if (!campaign) throw new Error("PROGRAM_UNAVAILABLE");
      }
      const created = await tx.recurringDonation.create({
        data: {
          reference, name: input.name, email: input.email || null, phone: input.phone || null,
          amountMinor: input.amount, currency: input.currency, frequency: input.frequency,
          purpose: input.purpose, language: input.language, campaignId,
          consentedAt: now, nextDueAt: now,
        },
        select: { id: true, reference: true, createdAt: true, nextDueAt: true },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "RecurringDonation", entityId: created.id,
          after: { amountMinor: input.amount.toString(), currency: input.currency, frequency: input.frequency,
            purpose: input.purpose, campaignId, consentedAt: now.toISOString(), status: "ACTIVE" } },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ accepted: true, reference: recurring.reference, receivedAt: recurring.createdAt,
      nextDueAt: recurring.nextDueAt, paymentRequired: true, message: "COMMITMENT_RECORDED_PAYMENT_NOT_CHARGED" }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    if (error instanceof Error && error.message === "PROGRAM_UNAVAILABLE") return NextResponse.json({ error: "PROGRAM_UNAVAILABLE" }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002" || error.code === "P2034") return NextResponse.json({ error: "REQUEST_CONFLICT" }, { status: 409 });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
