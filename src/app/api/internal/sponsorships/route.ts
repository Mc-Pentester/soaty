import { DonationIntentStatus, DonationStatus, RecurringDonationStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

const beneficiarySummary = { id: true, reference: true, name: true, ageBand: true } as const;

export async function GET() {
  try {
    await requirePermission("sponsorships:read");
    const [beneficiaries, commitments, intents, donations] = await Promise.all([
      prisma.beneficiary.findMany({
        where: { active: true, family: { active: true } },
        orderBy: [{ reference: "asc" }],
        take: 500,
        select: { ...beneficiarySummary, _count: { select: { recurringDonations: true, donationIntents: true, donations: true } } },
      }),
      prisma.recurringDonation.findMany({
        where: { purpose: "INDIVIDUAL_SPONSORSHIP" },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 200,
        select: { id: true, reference: true, name: true, email: true, phone: true, amountMinor: true, currency: true,
          frequency: true, status: true, nextDueAt: true, createdAt: true, beneficiary: { select: beneficiarySummary } },
      }),
      prisma.donationIntent.findMany({
        where: { purpose: "INDIVIDUAL_SPONSORSHIP" },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: { id: true, reference: true, name: true, email: true, phone: true, amountMinor: true, currency: true,
          status: true, createdAt: true, beneficiary: { select: beneficiarySummary } },
      }),
      prisma.donation.findMany({
        where: { purpose: "INDIVIDUAL_SPONSORSHIP", beneficiaryId: null, status: { in: [DonationStatus.PENDING, DonationStatus.VALIDATED] } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, receiptNumber: true, amountMinor: true, currency: true, status: true, channel: true, createdAt: true,
          donor: { select: { name: true } }, campaign: { select: { title: true } } },
      }),
    ]);
    const beneficiaryIds = beneficiaries.map(item => item.id);
    const totals = beneficiaryIds.length ? await prisma.donation.groupBy({
      by: ["beneficiaryId", "currency"],
      where: { beneficiaryId: { in: beneficiaryIds }, status: DonationStatus.VALIDATED },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }) : [];
    const giving = new Map<string, { HTG: string; USD: string; count: number }>();
    for (const row of totals) {
      if (!row.beneficiaryId) continue;
      const current = giving.get(row.beneficiaryId) ?? { HTG: "0", USD: "0", count: 0 };
      current[row.currency] = (BigInt(current[row.currency]) + (row._sum.amountMinor ?? 0n)).toString();
      current.count += row._count._all;
      giving.set(row.beneficiaryId, current);
    }
    return NextResponse.json({
      beneficiaries: beneficiaries.map(item => ({ ...item, giving: giving.get(item.id) ?? { HTG: "0", USD: "0", count: 0 } })),
      commitments: commitments.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
      intents: intents.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
      donations: donations.map(item => ({ ...item, name: item.donor?.name ?? "Donateur non renseigné", reference: item.receiptNumber, amountMinor: item.amountMinor.toString(), email: null, phone: null })),
      rules: { childProfilesPublic: false, onlyValidatedDonationsCount: true, currenciesSeparated: true, automaticRecurringCharge: false },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}

const assignment = z.object({
  targetType: z.enum(["COMMITMENT", "INTENT", "DONATION"]),
  targetId: z.string().min(1).max(64),
  beneficiaryId: z.string().min(1).max(64).nullable(),
});

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("sponsorships:manage");
    const input = assignment.parse(await parseJsonBody(request));
    const result = await prisma.$transaction(async tx => {
      if (input.beneficiaryId) {
        const beneficiary = await tx.beneficiary.findFirst({
          where: { id: input.beneficiaryId, active: true, family: { active: true } },
          select: { id: true, reference: true },
        });
        if (!beneficiary) throw new Error("BENEFICIARY_UNAVAILABLE");
      }

      let beforeBeneficiaryId: string | null = null;
      let entityType = "";
      if (input.targetType === "COMMITMENT") {
        const before = await tx.recurringDonation.findUnique({ where: { id: input.targetId }, select: { id: true, purpose: true, status: true, beneficiaryId: true } });
        if (!before) throw new Error("TARGET_NOT_FOUND");
        if (before.purpose !== "INDIVIDUAL_SPONSORSHIP") throw new Error("NOT_INDIVIDUAL_SPONSORSHIP");
        if (before.status === RecurringDonationStatus.CANCELLED) throw new Error("TARGET_CLOSED");
        beforeBeneficiaryId = before.beneficiaryId;
        await tx.recurringDonation.update({ where: { id: before.id }, data: { beneficiaryId: input.beneficiaryId } });
        entityType = "RecurringDonation";
      } else if (input.targetType === "INTENT") {
        const before = await tx.donationIntent.findUnique({
          where: { id: input.targetId },
          select: { id: true, purpose: true, status: true, beneficiaryId: true, paymentAttempts: { select: { donation: { select: { id: true, beneficiaryId: true } } } } },
        });
        if (!before) throw new Error("TARGET_NOT_FOUND");
        if (before.purpose !== "INDIVIDUAL_SPONSORSHIP") throw new Error("NOT_INDIVIDUAL_SPONSORSHIP");
        if (before.status === DonationIntentStatus.CLOSED) throw new Error("TARGET_CLOSED");
        beforeBeneficiaryId = before.beneficiaryId;
        await tx.donationIntent.update({ where: { id: before.id }, data: { beneficiaryId: input.beneficiaryId } });
        const linkedDonations = before.paymentAttempts.flatMap(attempt => attempt.donation ? [attempt.donation] : []);
        const linkedDonationIds = linkedDonations.map(donation => donation.id);
        if (linkedDonationIds.length) {
          await tx.donation.updateMany({ where: { id: { in: linkedDonationIds } }, data: { beneficiaryId: input.beneficiaryId } });
          for (const donation of linkedDonations) {
            await tx.auditLog.create({ data: { action: "UPDATE", entityType: "Donation", entityId: donation.id, actorId: actor.id,
              before: { beneficiaryId: donation.beneficiaryId },
              after: { beneficiaryId: input.beneficiaryId, assignmentType: "INDIVIDUAL_SPONSORSHIP", sourceIntentId: before.id } } });
          }
        }
        entityType = "DonationIntent";
      } else {
        const before = await tx.donation.findUnique({ where: { id: input.targetId }, select: { id: true, beneficiaryId: true, status: true, purpose: true } });
        if (!before) throw new Error("TARGET_NOT_FOUND");
        if (before.purpose !== "INDIVIDUAL_SPONSORSHIP") throw new Error("NOT_INDIVIDUAL_SPONSORSHIP");
        if (before.status === DonationStatus.CANCELLED) throw new Error("TARGET_CLOSED");
        beforeBeneficiaryId = before.beneficiaryId;
        await tx.donation.update({ where: { id: before.id }, data: { beneficiaryId: input.beneficiaryId } });
        entityType = "Donation";
      }
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType, entityId: input.targetId, actorId: actor.id,
          before: { beneficiaryId: beforeBeneficiaryId },
          after: { beneficiaryId: input.beneficiaryId, assignmentType: "INDIVIDUAL_SPONSORSHIP" } },
      });
      return { targetType: input.targetType, targetId: input.targetId, beneficiaryId: input.beneficiaryId };
    });
    return NextResponse.json({ assignment: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "BENEFICIARY_UNAVAILABLE") return NextResponse.json({ error: error.message }, { status: 409 });
    if (error instanceof Error && error.message === "TARGET_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof Error && ["NOT_INDIVIDUAL_SPONSORSHIP", "TARGET_CLOSED"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 409 });
    return fail(error);
  }
}
