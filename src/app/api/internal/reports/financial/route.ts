import { Currency, DonationStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { parseReportDateRange } from "@/lib/report-date-range";
import { prisma } from "@/lib/prisma";
import { ORGANIZATION_DOCUMENT_IDENTITY } from "@/lib/organization-identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  try {
    await requirePermission("reports:read");
    const params = new URL(request.url).searchParams;
    const fromValue = params.get("from");
    const toValue = params.get("to");
    const { from, to } = parseReportDateRange(fromValue, toValue);
    const dateFilter = from || to ? { gte: from ?? undefined, lt: to ?? undefined } : undefined;
    const donationWhere: Prisma.DonationWhereInput = {
      status: DonationStatus.VALIDATED,
      ...(dateFilter ? { validatedAt: dateFilter } : {}),
    };
    const expenseWhere: Prisma.ExpenseWhereInput = { approval: { is: { status: "APPROVED" } }, ...(dateFilter ? { incurredAt: dateFilter } : {}) };
    const budgetWhere: Prisma.BudgetWhereInput = {
      ...(to ? { startsAt: { lt: to } } : {}),
      ...(from ? { endsAt: { gt: from } } : {}),
    };

    const [donationTotals, expenseTotals, channelTotals, campaignTotals, categoryTotals, pendingCount, budgets] = await Promise.all([
      prisma.donation.groupBy({ by: ["currency"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.expense.groupBy({ by: ["currency"], where: expenseWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.groupBy({ by: ["currency", "channel"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.groupBy({ by: ["currency", "campaignId"], where: donationWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.expense.groupBy({ by: ["currency", "category"], where: expenseWhere, _sum: { amountMinor: true }, _count: { _all: true } }),
      prisma.donation.count({ where: { status: DonationStatus.PENDING, ...(dateFilter ? { createdAt: dateFilter } : {}) } }),
      prisma.budget.findMany({
        where: budgetWhere,
        orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
        include: { campaign: { select: { title: true } }, program: { select: { title: true } } },
      }),
    ]);

    const campaignIds = [...new Set(campaignTotals.map((row) => row.campaignId).filter((id): id is string => Boolean(id)))];
    const campaigns = await prisma.campaign.findMany({ where: { id: { in: campaignIds } }, select: { id: true, title: true } });
    const campaignNames = new Map(campaigns.map((campaign) => [campaign.id, campaign.title]));
    const budgetIds = budgets.map((budget) => budget.id);
    const budgetActuals = budgetIds.length ? await prisma.expense.groupBy({
      by: ["budgetId"],
      where: { ...expenseWhere, budgetId: { in: budgetIds } },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }) : [];
    const actualsByBudget = new Map(budgetActuals.map((row) => [row.budgetId, {
      amountMinor: (row._sum.amountMinor ?? 0n).toString(),
      count: row._count._all,
    }]));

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

    const byChannel = channelTotals.map((row) => ({
      currency: row.currency, channel: row.channel, amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
    }));
    const byCampaign = campaignTotals.map((row) => ({
      currency: row.currency, campaignId: row.campaignId,
      campaign: row.campaignId ? campaignNames.get(row.campaignId) ?? "Campagne inconnue" : "Fonds général",
      amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
    }));
    const byExpenseCategory = categoryTotals.map((row) => ({
      currency: row.currency, category: row.category,
      amountMinor: (row._sum.amountMinor ?? 0n).toString(), count: row._count._all,
    }));
    const byBudget = budgets.map((budget) => ({
      id: budget.id,
      name: budget.name,
      scope: budget.campaign?.title ?? budget.program?.title ?? "Cible inconnue",
      scopeType: budget.campaignId ? "CAMPAIGN" : "PROGRAM",
      currency: budget.currency,
      allocatedMinor: budget.amountMinor.toString(),
      expensesInPeriodMinor: actualsByBudget.get(budget.id)?.amountMinor ?? "0",
      expenseCountInPeriod: actualsByBudget.get(budget.id)?.count ?? 0,
      startsAt: budget.startsAt.toISOString(),
      endsAt: budget.endsAt.toISOString(),
    }));

    if (params.get("format") === "csv") {
      const lines = [
        [ORGANIZATION_DOCUMENT_IDENTITY.name, ORGANIZATION_DOCUMENT_IDENTITY.fullName].map(csvCell).join(","),
        [ORGANIZATION_DOCUMENT_IDENTITY.address, ORGANIZATION_DOCUMENT_IDENTITY.phone, ORGANIZATION_DOCUMENT_IDENTITY.email, ORGANIZATION_DOCUMENT_IDENTITY.website].filter((value): value is string => Boolean(value)).map(csvCell).join(","),
        ["Document officiel", "État de transparence financière", "Édité le", new Date().toISOString()].map(csvCell).join(","),
        [],
        ["SYNTHÈSE", "Devise", "Dons validés (unités mineures)", "Nombre de dons validés", "Dépenses (unités mineures)", "Nombre de dépenses", "Solde (unités mineures)"].map(csvCell).join(","),
        ...summary.map((row) => ["", row.currency, row.validatedDonationsMinor, row.validatedDonationCount, row.expensesMinor, row.expenseCount, row.balanceMinor].map(csvCell).join(",")),
        [],
        ["DONS PAR CAMPAGNE", "Campagne", "Devise", "Montant (unités mineures)", "Nombre"].map(csvCell).join(","),
        ...byCampaign.map((row) => ["", row.campaign, row.currency, row.amountMinor, row.count].map(csvCell).join(",")),
        [],
        ["DONS PAR CANAL", "Canal", "Devise", "Montant (unités mineures)", "Nombre"].map(csvCell).join(","),
        ...byChannel.map((row) => ["", row.channel, row.currency, row.amountMinor, row.count].map(csvCell).join(",")),
        [],
        ["DÉPENSES PAR CATÉGORIE", "Catégorie", "Devise", "Montant (unités mineures)", "Nombre"].map(csvCell).join(","),
        ...byExpenseCategory.map((row) => ["", row.category, row.currency, row.amountMinor, row.count].map(csvCell).join(",")),
        [],
        ["BUDGETS", "Budget", "Cible", "Type", "Devise", "Enveloppe (unités mineures)", "Dépenses de la période (unités mineures)", "Nombre de dépenses", "Début", "Fin"].map(csvCell).join(","),
        ...byBudget.map((row) => ["", row.name, row.scope, row.scopeType, row.currency, row.allocatedMinor, row.expensesInPeriodMinor, row.expenseCountInPeriod, row.startsAt, row.endsAt].map(csvCell).join(",")),
      ];
      return new NextResponse("\uFEFF" + lines.join("\r\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="soaty-etat-de-transparence-financiere.csv"',
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return NextResponse.json({
      period: { from: fromValue, to: toValue, timeZone: "America/Port-au-Prince" },
      summary,
      pendingDonationCount: pendingCount,
      byChannel,
      byCampaign,
      byExpenseCategory,
      byBudget,
      budgetActualsPeriod: { from: fromValue, to: toValue },
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    if (error instanceof Error && error.message === "INVALID_DATE") return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_DATE_RANGE") return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
