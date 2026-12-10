import { NextResponse } from "next/server";
import { DonationStatus, Prisma } from "@prisma/client";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const PAGE_SIZE = 25;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("donors:read");
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    const requestedPage = Number(params.get("page") ?? "1");
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) {
      return NextResponse.json({ error: "INVALID_PAGE" }, { status: 400 });
    }
    const donor = await prisma.donor.findUnique({
      where: { id },
      select: { id: true, name: true, createdAt: true },
    });
    if (!donor) return NextResponse.json({ error: "DONOR_NOT_FOUND" }, { status: 404 });

    const where: Prisma.DonationWhereInput = { donorId: id };
    const [total, totals, donations] = await Promise.all([
      prisma.donation.count({ where }),
      prisma.donation.groupBy({
        by: ["currency"],
        where: { ...where, status: DonationStatus.VALIDATED },
        _sum: { amountMinor: true },
        _count: { _all: true },
      }),
      prisma.donation.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (requestedPage - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true, receiptNumber: true, finalReceiptNumber: true, amountMinor: true,
          currency: true, channel: true, status: true, createdAt: true, validatedAt: true,
          campaign: { select: { title: true } },
        },
      }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const rows = page === requestedPage ? donations : await prisma.donation.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: {
        id: true, receiptNumber: true, finalReceiptNumber: true, amountMinor: true,
        currency: true, channel: true, status: true, createdAt: true, validatedAt: true,
        campaign: { select: { title: true } },
      },
    });
    return NextResponse.json({
      donor, page, pageSize: PAGE_SIZE, total, totalPages,
      validatedTotals: totals.map((row) => ({
        currency: row.currency, amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
      })),
      donations: rows.map((row) => ({ ...row, amountMinor: row.amountMinor.toString() })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
