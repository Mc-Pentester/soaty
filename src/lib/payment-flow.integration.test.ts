import { createHmac, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { POST as receiveTranzakWebhook } from "@/app/api/webhooks/tranzak/route";
import { GET as deliverReceiptOutbox } from "@/app/api/cron/payment-email-outbox/route";

describe("complete simulated Tranzak settlement", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("validates the donation in PostgreSQL, issues one receipt and delivers its PDF email", async () => {
    const suffix = randomUUID().replaceAll("-", "").toUpperCase();
    const reference = "SOATY-PAY-" + suffix;
    const transactionId = "sim_" + suffix;
    const eventId = "payment.success:" + transactionId;
    const webhookSecret = "whsec_soaty_integration_test_secret";
    const outboxSecret = "soaty-integration-outbox-secret-32-characters";
    const email = "soaty-integration-" + suffix.toLowerCase() + "@example.test";
    let intentId: string | undefined;
    let attemptId: string | undefined;
    let donorId: string | undefined;

    vi.stubEnv("TRANZAK_WEBHOOK_SECRET", webhookSecret);
    vi.stubEnv("PAYMENT_EMAIL_OUTBOX_SECRET", outboxSecret);
    vi.stubEnv("RESEND_API_KEY", "re_test_integration");
    vi.stubEnv("RESEND_FROM_EMAIL", "SOATY <receipts@example.test>");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ id: "resend_sim_" + suffix }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )));

    try {
      const intent = await prisma.donationIntent.create({
        data: {
          reference: "SOATY-INT-" + suffix,
          name: "Donateur Integration",
          email,
          amountMinor: 125000n,
          currency: "HTG",
          language: "HT",
        },
      });
      intentId = intent.id;

      const attempt = await prisma.paymentAttempt.create({
        data: {
          reference,
          provider: "TRANZAK",
          paymentMethod: "MONCASH",
          amountMinor: 125000n,
          currency: "HTG",
          donationIntentId: intent.id,
        },
      });
      attemptId = attempt.id;

      const rawBody = JSON.stringify({
        event: "payment.success",
        data: {
          transaction_id: transactionId,
          amount: "1250.00",
          currency: "HTG",
          status: "completed",
          reference,
        },
      });
      const signature = createHmac("sha256", webhookSecret).update(rawBody, "utf8").digest("hex");
      const webhookResponse = await receiveTranzakWebhook(new Request("https://soaty.test/api/webhooks/tranzak", {
        method: "POST",
        headers: { "content-type": "application/json", "x-tranzak-signature": signature, "x-tranzak-event": "payment.success" },
        body: rawBody,
      }));

      expect(webhookResponse.status).toBe(200);
      expect(await webhookResponse.json()).toEqual({ received: true });

      const settledAttempt = await prisma.paymentAttempt.findUnique({
        where: { id: attempt.id },
        include: { donation: true, donationIntent: true },
      });
      expect(settledAttempt?.status).toBe("COMPLETED");
      expect(settledAttempt?.providerTransactionId).toBe(transactionId);
      expect(settledAttempt?.donationIntent.status).toBe("PAID");
      expect(settledAttempt?.donation).toMatchObject({
        status: "VALIDATED",
        currency: "HTG",
        amountMinor: 125000n,
        channel: "MOBILE_MONEY",
      });
      expect(settledAttempt?.donation?.finalReceiptNumber).toMatch(/^SOATY-\d{8}-[A-F0-9]{10}$/);
      donorId = settledAttempt?.donation?.donorId ?? undefined;

      const outboxBeforeDelivery = await prisma.emailOutbox.findUnique({
        where: { dedupeKey: "donation-receipt:" + settledAttempt?.donation?.id },
      });
      expect(outboxBeforeDelivery).toMatchObject({
        recipient: email,
        status: "PENDING",
      });
      expect(outboxBeforeDelivery?.payload).toMatchObject({
        language: "HT",
        amountMinor: "125000",
        currency: "HTG",
        receiptNumber: settledAttempt?.donation?.finalReceiptNumber,
      });

      // A repeated signed webhook is acknowledged but cannot create another donation or receipt.
      const replayResponse = await receiveTranzakWebhook(new Request("https://soaty.test/api/webhooks/tranzak", {
        method: "POST",
        headers: { "content-type": "application/json", "x-tranzak-signature": signature, "x-tranzak-event": "payment.success" },
        body: rawBody,
      }));
      expect(replayResponse.status).toBe(200);
      expect(await replayResponse.json()).toMatchObject({ received: true, duplicate: true });
      expect(await prisma.donation.count({ where: { paymentAttemptId: attempt.id } })).toBe(1);

      const diagnosticNow = new Date();
      const outboxDiagnostic = await prisma.$queryRaw`
        SELECT
          "id",
          "status"::text AS status,
          "nextAttemptAt",
          "createdAt",
          statement_timestamp() AS database_now,
          "nextAttemptAt" <= ${diagnosticNow} AS eligible_by_node_time,
          "nextAttemptAt" <= statement_timestamp() AS eligible_by_database_time
        FROM "EmailOutbox"
        WHERE "id" = ${outboxBeforeDelivery!.id}
      `;
      console.log("EMAIL OUTBOX DIAGNOSTIC:", outboxDiagnostic);
      console.log("NODE TIME:", diagnosticNow.toISOString());

      const deliveryResponse = await deliverReceiptOutbox(new Request("https://soaty.test/api/cron/payment-email-outbox", {
        method: "GET",
        headers: { authorization: "Bearer " + outboxSecret },
      }));
      expect(deliveryResponse.status).toBe(200);
      expect(await deliveryResponse.json()).toMatchObject({ claimed: 1, sent: 1, deferred: 0, permanentlyFailed: 0 });

      const delivered = await prisma.emailOutbox.findUnique({ where: { id: outboxBeforeDelivery!.id } });
      expect(delivered).toMatchObject({ status: "SENT", providerMessageId: "resend_sim_" + suffix });
      const fetchMock = vi.mocked(fetch);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(requestBody.to).toEqual([email]);
      expect(requestBody.text).toContain("Bonjou Donateur Integration");
      expect(requestBody.attachments[0].filename).toContain(".pdf");
      expect(Buffer.from(requestBody.attachments[0].content, "base64").subarray(0, 4).toString()).toBe("%PDF");
    } finally {
      if (attemptId) {
        const donation = await prisma.donation.findUnique({ where: { paymentAttemptId: attemptId } });
        if (donation) {
          await prisma.auditLog.deleteMany({ where: { OR: [{ donationId: donation.id }, { entityId: donation.id }] } });
          await prisma.donation.delete({ where: { id: donation.id } });
        }
        await prisma.auditLog.deleteMany({ where: { entityId: attemptId } });
        await prisma.providerWebhookEvent.deleteMany({ where: { id: eventId } });
        await prisma.paymentAttempt.delete({ where: { id: attemptId } });
      }
      if (intentId) {
        await prisma.auditLog.deleteMany({ where: { entityId: intentId } });
        await prisma.donationIntent.delete({ where: { id: intentId } });
      }
      if (donorId) {
        await prisma.auditLog.deleteMany({ where: { donorId } });
        await prisma.donor.deleteMany({ where: { id: donorId, donations: { none: {} } } });
      }
      await prisma.emailOutbox.deleteMany({ where: { recipient: email } });
    }
  });
});
