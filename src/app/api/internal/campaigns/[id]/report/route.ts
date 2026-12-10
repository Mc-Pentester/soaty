import { NextResponse } from "next/server";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    // Campaign-level financial reports are restricted until the data model can
    // express which campaigns belong to each project manager.
    await requireRole(["ADMIN", "TREASURER"]);
    const { id } = await context.params;
    const campaign = await prisma.campaign.findUnique({
      where: { id },
      select: { id: true, title: true, targetMinor: true, targetCurrency: true, status: true },
    });
    if (!campaign) return NextResponse.json({ error: "CAMPAIGN_NOT_FOUND" }, { status: 404 });

    const [totals, donations] = await Promise.all([
      prisma.donation.groupBy({
        by: ["currency"],
        where: { campaignId: id, status: "VALIDATED" },
        _sum: { amountMinor: true },
        _count: { _all: true },
      }),
      prisma.donation.findMany({
        where: { campaignId: id, status: "VALIDATED" },
        orderBy: [{ validatedAt: "desc" }, { createdAt: "desc" }],
        take: 100,
        select: { id: true, amountMinor: true, currency: true, validatedAt: true, createdAt: true, finalReceiptNumber: true },
      }),
    ]);

    return NextResponse.json({
      campaign: { ...campaign, targetMinor: campaign.targetMinor.toString() },
      totals: totals.map(row => ({
        currency: row.currency,
        amountMinor: (row._sum.amountMinor ?? 0n).toString(),
        count: row._count._all,
      })),
      contributions: donations.map(row => ({
        id: row.id,
        amountMinor: row.amountMinor.toString(),
        currency: row.currency,
        validatedAt: row.validatedAt,
        createdAt: row.createdAt,
        receiptNumber: row.finalReceiptNumber,
      })),
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
