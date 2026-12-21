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

const PAGE_SIZE = 25;
function pageParam(url: URL, key: string) {
  const value = Number(url.searchParams.get(key) ?? "1");
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
}

export async function GET(request: Request) {
  try {
    await requirePermission("sponsorships:read");
    const url = new URL(request.url);
    const pages = {
      beneficiaries: pageParam(url, "beneficiariesPage"),
      commitments: pageParam(url, "commitmentsPage"),
      intents: pageParam(url, "intentsPage"),
      donations: pageParam(url, "donationsPage"),
    };
    const search = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const beneficiaryWhere = {
      active: true,
      family: { active: true },
      ...(search ? { OR: [
        { name: { contains: search, mode: "insensitive" as const } },
        { reference: { contains: search, mode: "insensitive" as const } },
      ] } : {}),
    };
    const donationWhere = { purpose: "INDIVIDUAL_SPONSORSHIP" as const, beneficiaryId: null, status: { in: [DonationStatus.PENDING, DonationStatus.VALIDATED] } };
    const [beneficiaries, beneficiaryCount, commitments, commitmentCount, intents, intentCount, donations, donationCount] = await Promise.all([
      prisma.beneficiary.findMany({
        where: beneficiaryWhere,
        orderBy: [{ reference: "asc" }],
        skip: (pages.beneficiaries - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { ...beneficiarySummary, _count: { select: { recurringDonations: true, donationIntents: true, donations: true } } },
      }),
      prisma.beneficiary.count({ where: beneficiaryWhere }),
      prisma.recurringDonation.findMany({
        where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: RecurringDonationStatus.CANCELLED } },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip: (pages.commitments - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, reference: true, name: true, email: true, phone: true, amountMinor: true, currency: true,
          frequency: true, status: true, nextDueAt: true, createdAt: true, beneficiary: { select: beneficiarySummary } },
      }),
      prisma.recurringDonation.count({ where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: RecurringDonationStatus.CANCELLED } } }),
      prisma.donationIntent.findMany({
        where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: DonationIntentStatus.CLOSED } },
        orderBy: { createdAt: "desc" },
        skip: (pages.intents - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, reference: true, name: true, email: true, phone: true, amountMinor: true, currency: true,
          status: true, createdAt: true, beneficiary: { select: beneficiarySummary } },
      }),
      prisma.donationIntent.count({ where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: DonationIntentStatus.CLOSED } } }),
      prisma.donation.findMany({
        where: donationWhere,
        orderBy: { createdAt: "desc" },
        skip: (pages.donations - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, receiptNumber: true, amountMinor: true, currency: true, status: true, channel: true, createdAt: true,
          donor: { select: { name: true } }, campaign: { select: { title: true } } },
      }),
      prisma.donation.count({ where: donationWhere }),
    ]);
    const [unassignedCommitments, unassignedIntents] = await Promise.all([
      prisma.recurringDonation.count({ where: { purpose: "INDIVIDUAL_SPONSORSHIP", beneficiaryId: null, status: { not: RecurringDonationStatus.CANCELLED } } }),
      prisma.donationIntent.count({ where: { purpose: "INDIVIDUAL_SPONSORSHIP", beneficiaryId: null, status: { not: DonationIntentStatus.CLOSED } } }),
    ]);
    const assignmentBeneficiariesById = new Map<string, { id: string; reference: string; name: string; ageBand: string }>();
    for (const item of [...commitments, ...intents]) {
      if (item.beneficiary) assignmentBeneficiariesById.set(item.beneficiary.id, item.beneficiary);
    }
    const assignmentBeneficiaries = [...assignmentBeneficiariesById.values()];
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
      assignmentBeneficiaries,
      commitments: commitments.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
      intents: intents.map(item => ({ ...item, amountMinor: item.amountMinor.toString() })),
      donations: donations.map(item => ({ ...item, name: item.donor?.name ?? "Donateur non renseigné", reference: item.receiptNumber, amountMinor: item.amountMinor.toString(), email: null, phone: null })),
      summary: { unassigned: unassignedCommitments + unassignedIntents + donationCount },
      pagination: {
        pageSize: PAGE_SIZE,
        beneficiaries: { page: pages.beneficiaries, total: beneficiaryCount, totalPages: Math.ceil(beneficiaryCount / PAGE_SIZE) },
        commitments: { page: pages.commitments, total: commitmentCount, totalPages: Math.ceil(commitmentCount / PAGE_SIZE) },
        intents: { page: pages.intents, total: intentCount, totalPages: Math.ceil(intentCount / PAGE_SIZE) },
        donations: { page: pages.donations, total: donationCount, totalPages: Math.ceil(donationCount / PAGE_SIZE) },
      },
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
