import { Currency, DonationStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { parseReportDateRange } from "@/lib/report-date-range";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: string | number) {
  const text = String(value);
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  try {
    await requirePermission("treasury:read");
    const params = new URL(request.url).searchParams;
    const fromValue = params.get("from");
    const toValue = params.get("to");
    const { from, to } = parseReportDateRange(fromValue, toValue);
    const dateFilter = from || to
      ? { gte: from ?? undefined, lt: to ?? undefined }
      : undefined;
    const donationWhere: Prisma.DonationWhereInput = {
      status: DonationStatus.VALIDATED,
      ...(dateFilter ? { validatedAt: dateFilter } : {}),
    };
    const expenseWhere: Prisma.ExpenseWhereInput = dateFilter ? { incurredAt: dateFilter } : {};
    const [donationTotals, expenseTotals, channelTotals, campaignTotals, pendingCount] = await Promise.all([
      prisma.donation.groupBy({ by: ["currency"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.expense.groupBy({ by: ["currency"], where: expenseWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.groupBy({ by: ["currency", "channel"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.groupBy({ by: ["currency", "campaignId"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.count({ where: { status: DonationStatus.PENDING, ...(dateFilter ? { createdAt: dateFilter } : {}) } }),
    ]);
    const campaignIds = [...new Set(campaignTotals.map((row) => row.campaignId).filter((id): id is string => Boolean(id)))];
    const campaigns = await prisma.campaign.findMany({ where: { id: { in: campaignIds } }, select: { id: true, title: true } });
    const campaignNames = new Map(campaigns.map((campaign) => [campaign.id, campaign.title]));
    const currencies: Currency[] = ["HTG", "USD"];
    const summary = currencies.map((currency) => {
      const donations = donationTotals.find((row) => row.currency === currency);
      const expenses = expenseTotals.find((row) => row.currency === currency);
      const received = donations?._sum.amountMinor ?? 0n;
      const spent = expenses?._sum.amountMinor ?? 0n;
      return {
        currency, validatedDonationsMinor: received.toString(), validatedDonationCount: donations?._count._all ?? 0,
        expensesMinor: spent.toString(), expenseCount: expenses?._count._all ?? 0,
        balanceMinor: (received - spent).toString(),
      };
    });
    if (params.get("format") === "csv") {
      const lines = [
        ["Devise", "Dons validés (unités mineures)", "Nombre de dons validés", "Dépenses (unités mineures)", "Nombre de dépenses", "Solde (unités mineures)"].map(csvCell).join(","),
        ...summary.map((row) => [row.currency, row.validatedDonationsMinor, row.validatedDonationCount, row.expensesMinor, row.expenseCount, row.balanceMinor].map(csvCell).join(",")),
      ];
      return new NextResponse("\uFEFF" + lines.join("\r\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="soaty-synthese-financiere.csv"',
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    return NextResponse.json({
      period: { from: fromValue, to: toValue, timeZone: "America/Port-au-Prince" },
      summary,
      pendingDonationCount: pendingCount,
      byChannel: channelTotals.map((row) => ({
        currency: row.currency, channel: row.channel, amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
      })),
      byCampaign: campaignTotals.map((row) => ({
        currency: row.currency, campaignId: row.campaignId, campaign: row.campaignId ? campaignNames.get(row.campaignId) ?? "Campagne inconnue" : "Fonds général",
        amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    if (error instanceof Error && error.message === "INVALID_DATE") return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_DATE_RANGE") return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
