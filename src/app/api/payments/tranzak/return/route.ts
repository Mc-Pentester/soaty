import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decimalToMinor, retrieveTranzakPayment, TranzakError, verifyTranzakReturnQuery, webhookSecret } from "@/lib/tranzak";
import { settleTranzakAttempt } from "@/lib/payment-settlement";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const requestUrl = request.url;
  const questionMark = requestUrl.indexOf("?");
  const rawQuery = questionMark >= 0 ? requestUrl.slice(questionMark + 1) : "";
  try {
    if (!verifyTranzakReturnQuery(rawQuery, webhookSecret())) {
      return NextResponse.json({ error: "INVALID_RETURN_SIGNATURE" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "RETURN_VERIFICATION_NOT_CONFIGURED" }, { status: 503 });
  }

  const params = new URLSearchParams(rawQuery);
  const transactionId = params.get("transaction_id") || "";
  const reference = params.get("reference") || "";
  if (!transactionId || !reference) return NextResponse.json({ error: "INVALID_RETURN_PARAMETERS" }, { status: 400 });

  try {
    const attempt = await prisma.paymentAttempt.findUnique({ where: { reference } });
    if (!attempt || attempt.provider !== "TRANZAK") return NextResponse.json({ error: "PAYMENT_NOT_FOUND" }, { status: 404 });
    const payment = await retrieveTranzakPayment(transactionId);
    if (payment.transactionId !== transactionId || payment.reference !== reference
      || payment.amountMinor !== attempt.amountMinor || payment.currency !== attempt.currency) {
      return NextResponse.json({ error: "PAYMENT_DETAILS_MISMATCH" }, { status: 409 });
    }
    const returnedAmount = params.get("amount");
    const returnedCurrency = params.get("currency");
    if (!returnedAmount || !returnedCurrency || decimalToMinor(returnedAmount) !== attempt.amountMinor || returnedCurrency !== attempt.currency) {
      return NextResponse.json({ error: "RETURN_AMOUNT_MISMATCH" }, { status: 409 });
    }

    if (payment.status === "completed" || payment.status === "failed") {
      await settleTranzakAttempt({
        reference, transactionId,
        eventId: "return:" + transactionId + ":" + payment.status,
        eventType: "payment.return",
        status: payment.status,
      });
    }
    return NextResponse.redirect(new URL("/paiement/confirmation?reference=" + encodeURIComponent(reference), request.url));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.redirect(new URL("/paiement/confirmation?reference=" + encodeURIComponent(reference), request.url));
    }
    if (error instanceof TranzakError) return NextResponse.json({ error: "PROVIDER_VERIFICATION_UNAVAILABLE" }, { status: 503 });
    return NextResponse.json({ error: "PAYMENT_RETURN_FAILED" }, { status: 500 });
  }
}
