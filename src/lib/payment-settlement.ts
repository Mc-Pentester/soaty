import { randomUUID } from "node:crypto";
import { DonationChannel, DonationIntentStatus, DonationStatus, PaymentAttemptStatus, Prisma, RefundCaseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function receiptNumber() {
  return "SOATY-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase();
}

export async function settleTranzakAttempt(input: {
  reference: string;
  transactionId: string;
  eventId: string;
  eventType: string;
  status: "completed" | "failed";
}) {
  return prisma.$transaction(async tx => {
    const attempt = await tx.paymentAttempt.findUnique({
      where: { reference: input.reference },
      include: { donationIntent: { include: { campaign: { select: { title: true } } } } },
    });
    if (!attempt || attempt.provider !== "TRANZAK") throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
    if (attempt.providerTransactionId && attempt.providerTransactionId !== input.transactionId) {
      throw new Error("PROVIDER_TRANSACTION_MISMATCH");
    }

    // Serialize every settlement for the same donation intent. This closes the race
    // where two different attempts both receive a successful provider confirmation.
    await tx.$queryRaw`SELECT "id" FROM "DonationIntent" WHERE "id" = ${attempt.donationIntentId} FOR UPDATE`;
    // Read the allocation only after locking the intent so a concurrent staff
    // assignment cannot be lost between webhook lookup and donation creation.
    const donationIntent = await tx.donationIntent.findUniqueOrThrow({
      where: { id: attempt.donationIntentId },
      include: { campaign: { select: { title: true } } },
    });

    // PostgreSQL ON CONFLICT DO NOTHING makes replay detection atomic without
    // depending on Prisma model mocks or treating unrelated P2002 errors as replays.
    const insertedEvents = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO "ProviderWebhookEvent" ("id", "provider", "eventType", "transactionId")
      VALUES (${input.eventId}, 'TRANZAK', ${input.eventType}, ${input.transactionId})
      ON CONFLICT ("id") DO NOTHING
      RETURNING "id"
    `;
    if (insertedEvents.length === 0) {
      return { status: input.status, reference: attempt.reference, duplicatePayment: false, duplicateEvent: true };
    }

    const current = await tx.paymentAttempt.findUnique({ where: { id: attempt.id } });
    if (!current) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");

    if (input.status === "completed" && current.status !== PaymentAttemptStatus.COMPLETED) {
      const priorCompletedAttempt = await tx.paymentAttempt.findFirst({
        where: {
          donationIntentId: attempt.donationIntentId,
          id: { not: attempt.id },
          status: PaymentAttemptStatus.COMPLETED,
        },
        select: { id: true, reference: true },
      });

      if (priorCompletedAttempt) {
        // The provider has captured a second payment for one intent. Preserve the
        // provider-confirmed state, but never create a second donation/receipt.
        // Surface a reconciliation/refund task instead of silently losing the event.
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status: PaymentAttemptStatus.COMPLETED,
            providerTransactionId: input.transactionId,
            providerAmountMinor: attempt.amountMinor,
            providerCurrency: attempt.currency,
            completedAt: new Date(),
            failureReason: "DUPLICATE_PAYMENT_REQUIRES_REFUND",
          },
        });
        await tx.donationIntent.update({
          where: { id: attempt.donationIntentId },
          data: { status: DonationIntentStatus.PAID },
        });
        const existingRefundCase = await tx.refundCase.findUnique({ where: { paymentAttemptId: attempt.id }, select: { id: true } });
        const refundCase = await tx.refundCase.upsert({
          where: { paymentAttemptId: attempt.id },
          create: {
            paymentAttemptId: attempt.id,
            duplicateOfAttemptId: priorCompletedAttempt.id,
            providerTransactionId: input.transactionId,
            amountMinor: attempt.amountMinor,
            currency: attempt.currency,
            status: RefundCaseStatus.PENDING_REVIEW,
          },
          update: {},
        });
        if (!existingRefundCase) await tx.auditLog.create({
          data: {
            action: "CREATE",
            entityType: "RefundCase",
            entityId: refundCase.id,
            reason: "SECOND_PROVIDER_CAPTURE_REQUIRES_MANUAL_REFUND_REVIEW",
            after: {
              paymentAttemptId: attempt.id,
              duplicateOfAttemptId: priorCompletedAttempt.id,
              providerTransactionId: input.transactionId,
              amountMinor: attempt.amountMinor.toString(),
              currency: attempt.currency,
              status: refundCase.status,
            },
          },
        });
        await tx.auditLog.create({
          data: {
            action: "UPDATE",
            entityType: "PaymentAttempt",
            entityId: attempt.id,
            reason: "DUPLICATE_PAYMENT_REQUIRES_REFUND",
            before: { status: current.status },
            after: {
              status: "COMPLETED",
              provider: "TRANZAK",
              providerTransactionId: input.transactionId,
              duplicateOfAttemptId: priorCompletedAttempt.id,
              duplicateOfReference: priorCompletedAttempt.reference,
              requiresManualRefund: true,
            },
          },
        });
        return { status: input.status, reference: attempt.reference, duplicatePayment: true, duplicateEvent: false };
      }

      const existingDonation = await tx.donation.findUnique({ where: { paymentAttemptId: attempt.id } });
      if (!existingDonation) {
        const existingDonor = donationIntent.email
          ? await tx.donor.findFirst({ where: { email: donationIntent.email } })
          : donationIntent.phone
            ? await tx.donor.findFirst({ where: { phone: donationIntent.phone } })
            : null;
        const donor = existingDonor ?? await tx.donor.create({
          data: { name: donationIntent.name, email: donationIntent.email, phone: donationIntent.phone },
        });
        if (!existingDonor) {
          await tx.auditLog.create({
            data: { action: "CREATE", entityType: "Donor", entityId: donor.id, donorId: donor.id,
              after: { source: "TRANZAK_PAYMENT" } },
          });
        }
        const validatedAt = new Date();
        const finalReceiptNumber = receiptNumber();
        const donation = await tx.donation.create({
          data: {
            receiptNumber: "SOATY-ONLINE-" + attempt.reference,
            finalReceiptNumber,
            receiptIssuedAt: validatedAt,
            donorId: donor.id,
            campaignId: donationIntent.campaignId,
            purpose: donationIntent.purpose,
            beneficiaryId: donationIntent.beneficiaryId,
            amountMinor: attempt.amountMinor,
            currency: attempt.currency,
            channel: DonationChannel.MOBILE_MONEY,
            status: DonationStatus.VALIDATED,
            paymentAttemptId: attempt.id,
            validatedAt,
          },
        });
        await tx.auditLog.create({
          data: { action: "CREATE", entityType: "Donation", entityId: donation.id, donationId: donation.id,
            after: { status: "VALIDATED", purpose: donationIntent.purpose, beneficiaryId: donationIntent.beneficiaryId, finalReceiptNumber, provider: "TRANZAK", providerTransactionId: input.transactionId, amountMinor: attempt.amountMinor.toString(), currency: attempt.currency } },
        });
        if (donor.email) {
          await tx.emailOutbox.create({
            data: {
              dedupeKey: "donation-receipt:" + donation.id,
              recipient: donor.email,
              subject: donationIntent.language === "HT" ? "Konfimasyon don SOATY ou" : donationIntent.language === "EN" ? "Your SOATY donation confirmation" : "Confirmation de votre don SOATY",
              payload: {
                donationId: donation.id,
                language: donationIntent.language,
                donorName: donor.name,
                amountMinor: attempt.amountMinor.toString(),
                currency: attempt.currency,
                receiptNumber: finalReceiptNumber,
                issuedAt: validatedAt.toISOString(),
                campaignTitle: donationIntent.campaign?.title ?? null,
                channel: DonationChannel.MOBILE_MONEY,
              },
            },
          });
        }
      }
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: PaymentAttemptStatus.COMPLETED, providerTransactionId: input.transactionId, providerAmountMinor: attempt.amountMinor, providerCurrency: attempt.currency, completedAt: new Date(), failureReason: null },
      });
      await tx.donationIntent.update({ where: { id: attempt.donationIntentId }, data: { status: DonationIntentStatus.PAID } });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "PaymentAttempt", entityId: attempt.id,
          before: { status: current.status }, after: { status: "COMPLETED", provider: "TRANZAK", providerTransactionId: input.transactionId } },
      });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "DonationIntent", entityId: attempt.donationIntentId,
          before: { status: donationIntent.status }, after: { status: "PAID" } },
      });
    } else if (input.status === "failed" && current.status !== PaymentAttemptStatus.COMPLETED) {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: PaymentAttemptStatus.FAILED, providerTransactionId: input.transactionId, providerAmountMinor: attempt.amountMinor, providerCurrency: attempt.currency, failureReason: "PROVIDER_PAYMENT_FAILED" },
      });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "PaymentAttempt", entityId: attempt.id,
          before: { status: current.status }, after: { status: "FAILED", provider: "TRANZAK" } },
      });
    }
    return { status: input.status, reference: attempt.reference, duplicatePayment: false, duplicateEvent: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function failUnmatchedTranzakAttempt(reference: string) {
  return prisma.$transaction(async tx => {
    const attempt = await tx.paymentAttempt.findUnique({ where: { reference } });
    if (!attempt || attempt.provider !== "TRANZAK" || attempt.providerTransactionId
      || attempt.status === PaymentAttemptStatus.COMPLETED || attempt.status === PaymentAttemptStatus.FAILED) return false;
    await tx.paymentAttempt.update({
      where: { id: attempt.id },
      data: { status: PaymentAttemptStatus.FAILED, failureReason: "PROVIDER_REFERENCE_NOT_FOUND" },
    });
    await tx.auditLog.create({
      data: { action: "UPDATE", entityType: "PaymentAttempt", entityId: attempt.id,
        before: { status: attempt.status }, after: { status: "FAILED", reason: "PROVIDER_REFERENCE_NOT_FOUND" } },
    });
    return true;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
