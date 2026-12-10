import { NextResponse } from "next/server";
import { DonationStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const PAGE_SIZE = 20;
const donorFields = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional().transform((v) => v || null),
  phone: z.string().trim().max(40).optional().transform((v) => v || null),
});
const updateSchema = donorFields.partial().extend({ id: z.string().min(1).max(64) })
  .refine((v) => v.name !== undefined || v.email !== undefined || v.phone !== undefined, { message: "NO_CHANGES" });

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "DONOR_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const actor = await requirePermission("donors:read");
    const params = new URL(request.url).searchParams;
    const requestedPage = Number(params.get("page") ?? "1");
    const query = (params.get("q") ?? "").trim().slice(0, 100);
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) return NextResponse.json({ error: "INVALID_PAGE" }, { status: 400 });
    const where: Prisma.DonorWhereInput = query ? {
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { email: { contains: query, mode: "insensitive" } },
        { phone: { contains: query, mode: "insensitive" } },
      ],
    } : {};
    const total = await prisma.donor.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const donors = await prisma.donor.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: { id: true, name: true, email: true, phone: true, createdAt: true, _count: { select: { donations: true } } },
    });

    // Aggregate only validated donations. HTG and USD remain separate; pending
    // intents and failed/cancelled payments never contribute to donor lifetime giving.
    const givingRows = donors.length ? await prisma.donation.groupBy({
      by: ["donorId", "currency"],
      where: { donorId: { in: donors.map((donor) => donor.id) }, status: DonationStatus.VALIDATED },
      _sum: { amountMinor: true },
      _count: { _all: true },
      _max: { validatedAt: true },
    }) : [];
    const summaries = new Map<string, {
      totalHTG: bigint; totalUSD: bigint; validatedDonationCount: number; lastDonationAt: Date | null;
    }>();
    for (const row of givingRows) {
      if (!row.donorId) continue;
      const summary = summaries.get(row.donorId) ?? {
        totalHTG: 0n, totalUSD: 0n, validatedDonationCount: 0, lastDonationAt: null,
      };
      if (row.currency === "HTG") summary.totalHTG += row._sum.amountMinor ?? 0n;
      if (row.currency === "USD") summary.totalUSD += row._sum.amountMinor ?? 0n;
      summary.validatedDonationCount += row._count._all;
      if (row._max.validatedAt && (!summary.lastDonationAt || row._max.validatedAt > summary.lastDonationAt)) {
        summary.lastDonationAt = row._max.validatedAt;
      }
      summaries.set(row.donorId, summary);
    }

    return NextResponse.json({
      donors: donors.map((donor) => {
        const summary = summaries.get(donor.id);
        return {
          ...donor,
          givingSummary: {
            totalHTG: (summary?.totalHTG ?? 0n).toString(),
            totalUSD: (summary?.totalUSD ?? 0n).toString(),
            validatedDonationCount: summary?.validatedDonationCount ?? 0,
            lastDonationAt: summary?.lastDonationAt?.toISOString() ?? null,
          },
        };
      }),
      page, pageSize: PAGE_SIZE, total, totalPages,
      permissions: {
        canCreate: hasPermission(actor.role, "donors:create"),
        canManage: hasPermission(actor.role, "donors:manage"),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("donors:create");
    const input = donorFields.parse(await parseJsonBody(request));
    const donor = await prisma.$transaction(async (tx) => {
      const created = await tx.donor.create({ data: input });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "Donor", entityId: created.id, donorId: created.id, actorId: actor.id,
          after: { name: created.name, email: created.email, phone: created.phone } },
      });
      return created;
    });
    return NextResponse.json({ donor }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("donors:manage");
    const input = updateSchema.parse(await parseJsonBody(request));
    const donor = await prisma.$transaction(async (tx) => {
      const existing = await tx.donor.findUnique({ where: { id: input.id } });
      if (!existing) return null;
      const updated = await tx.donor.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
        },
      });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "Donor", entityId: updated.id, donorId: updated.id, actorId: actor.id,
          before: { name: existing.name, email: existing.email, phone: existing.phone },
          after: { name: updated.name, email: updated.email, phone: updated.phone } },
      });
      return updated;
    });
    if (!donor) return NextResponse.json({ error: "DONOR_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ donor });
  } catch (error) { return errorResponse(error); }
}
