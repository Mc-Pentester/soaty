import { DonationStatus, PaymentAttemptStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import {
  retrieveTranzakPayment,
  retrieveTranzakPaymentByReference,
  verifyTranzakPayment,
} from "@/lib/tranzak";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 10;
const ALLOWED_WINDOWS = [7, 30, 90] as const;

type ResultRow = {
  attemptId: string;
  reference: string;
  transactionId: string | null;
  createdAt: string;
  amountMinor: string;
  currency: "HTG" | "USD";
  localStatus: string;
  donationStatus: string | null;
  providerStatus: string | null;
  result: "MATCHED" | "PENDING" | "REVIEW" | "UNAVAILABLE";
  detail: string;
};

async function inspectAttempt(attempt: {
  id: string;
  reference: string;
  providerTransactionId: string | null;
  amountMinor: bigint;
  currency: "HTG" | "USD";
  status: PaymentAttemptStatus;
  createdAt: Date;
  donation: { status: DonationStatus; amountMinor: bigint; currency: "HTG" | "USD" } | null;
}): Promise<ResultRow> {
  const base = {
    attemptId: attempt.id,
    reference: attempt.reference,
    transactionId: attempt.providerTransactionId,
    createdAt: attempt.createdAt.toISOString(),
    amountMinor: attempt.amountMinor.toString(),
    currency: attempt.currency,
    localStatus: attempt.status,
    donationStatus: attempt.donation?.status ?? null,
  };

  try {
    const payment = attempt.providerTransactionId
      ? await retrieveTranzakPayment(attempt.providerTransactionId)
      : await retrieveTranzakPaymentByReference(attempt.reference);

    const mismatches: string[] = [];
    if (payment.reference !== attempt.reference) mismatches.push("La référence Tranzak ne correspond pas.");
    if (payment.amountMinor !== attempt.amountMinor) mismatches.push("Le montant Tranzak diffère du montant local.");
    if (payment.currency !== attempt.currency) mismatches.push("La devise Tranzak diffère de la devise locale.");
    if (attempt.providerTransactionId && payment.transactionId !== attempt.providerTransactionId) {
      mismatches.push("L’identifiant de transaction Tranzak diffère.");
    }
    if (mismatches.length) {
      return { ...base, transactionId: payment.transactionId, providerStatus: payment.status, result: "REVIEW", detail: mismatches.join(" ") };
    }

    // The provider's verification endpoint is queried separately from its stored
    // payment snapshot. This endpoint never settles attempts or changes donations.
    const verifiedStatus = await verifyTranzakPayment(payment.transactionId);
    if (verifiedStatus !== payment.status) {
      return {
        ...base,
        transactionId: payment.transactionId,
        providerStatus: verifiedStatus,
        result: "REVIEW",
        detail: "Le statut retourné par la vérification diffère de l’état enregistré chez Tranzak.",
      };
    }

    if (verifiedStatus === "completed") {
      if (attempt.status !== PaymentAttemptStatus.COMPLETED || !attempt.donation || attempt.donation.status !== DonationStatus.VALIDATED) {
        return {
          ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "REVIEW",
          detail: "Paiement confirmé par Tranzak, mais le paiement local ou le don n’est pas finalisé. Vérification manuelle requise.",
        };
      }
      if (attempt.donation.amountMinor !== attempt.amountMinor || attempt.donation.currency !== attempt.currency) {
        return {
          ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "REVIEW",
          detail: "Le don enregistré ne correspond pas au montant ou à la devise du paiement.",
        };
      }
      return { ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "MATCHED", detail: "Paiement confirmé et don validé : concordance." };
    }

    if (verifiedStatus === "failed") {
      if (attempt.status === PaymentAttemptStatus.COMPLETED || attempt.donation?.status === DonationStatus.VALIDATED) {
        return {
          ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "REVIEW",
          detail: "Tranzak indique un échec alors que le registre local indique un paiement terminé ou un don validé.",
        };
      }
      if (attempt.status !== PaymentAttemptStatus.FAILED) {
        return {
          ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "REVIEW",
          detail: "Tranzak indique un échec, mais le paiement local n’est pas marqué comme échoué.",
        };
      }
      return { ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "MATCHED", detail: "Échec confirmé par Tranzak et reflété localement." };
    }

    if (attempt.status === PaymentAttemptStatus.COMPLETED || attempt.donation?.status === DonationStatus.VALIDATED) {
      return {
        ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "REVIEW",
        detail: "Le registre local est terminé, mais Tranzak indique encore un paiement en attente ou en traitement.",
      };
    }
    return {
      ...base, transactionId: payment.transactionId, providerStatus: verifiedStatus, result: "PENDING",
      detail: "Le paiement est encore en attente ou en cours de traitement chez Tranzak.",
    };
  } catch {
    return {
      ...base,
      providerStatus: null,
      result: "UNAVAILABLE",
      detail: "Impossible de vérifier cette transaction auprès de Tranzak. Réessayez ultérieurement.",
    };
  }
}

export async function GET(request: Request) {
  try {
    await requirePermission("treasury:read");
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") ?? "30");
    if (!ALLOWED_WINDOWS.includes(requestedDays as (typeof ALLOWED_WINDOWS)[number])) {
      return NextResponse.json({ error: "INVALID_WINDOW", allowedDays: ALLOWED_WINDOWS }, { status: 400 });
    }

    const requestedPage = Number(params.get("page") ?? "1");
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 100000) {
      return NextResponse.json({ error: "INVALID_PAGE" }, { status: 400 });
    }

    const since = new Date(Date.now() - requestedDays * 24 * 60 * 60 * 1000);
    const where = { provider: "TRANZAK", createdAt: { gte: since } } as const;
    const [totalAttempts, attempts] = await Promise.all([
      prisma.paymentAttempt.count({ where }),
      prisma.paymentAttempt.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (requestedPage - 1) * MAX_ATTEMPTS,
        take: MAX_ATTEMPTS,
        select: {
          id: true,
          reference: true,
          providerTransactionId: true,
          amountMinor: true,
          currency: true,
          status: true,
          createdAt: true,
          donation: { select: { status: true, amountMinor: true, currency: true } },
        },
      }),
    ]);

    const rows: ResultRow[] = [];
    // Each page is capped at 10 attempts; provider calls run in batches of five.
    for (let index = 0; index < attempts.length; index += 5) {
      const batch = attempts.slice(index, index + 5);
      rows.push(...await Promise.all(batch.map(inspectAttempt)));
    }

    const summary = {
      matched: rows.filter(row => row.result === "MATCHED").length,
      pending: rows.filter(row => row.result === "PENDING").length,
      review: rows.filter(row => row.result === "REVIEW").length,
      unavailable: rows.filter(row => row.result === "UNAVAILABLE").length,
    };

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      windowDays: requestedDays,
      page: requestedPage,
      pageSize: MAX_ATTEMPTS,
      total: totalAttempts,
      totalPages: Math.ceil(totalAttempts / MAX_ATTEMPTS),
      hasPreviousPage: requestedPage > 1,
      hasNextPage: requestedPage * MAX_ATTEMPTS < totalAttempts,
      summary,
      rows,
      readOnly: true,
    }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    return NextResponse.json({ error: "RECONCILIATION_UNAVAILABLE" }, { status: 500 });
  }
}
