import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  settle: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { paymentAttempt: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/payment-settlement", () => ({
  settleTranzakAttempt: mocks.settle,
}));
vi.mock("@/lib/tranzak", () => ({
  decimalToMinor: (value: string | number) => {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  },
  verifyTranzakSignature: (_body: string, signature: string) => signature === "valid-signature",
  webhookSecret: () => "whsec_test_webhook_secret",
}));

import { POST } from "./route";

const secret = "whsec_test_webhook_secret";
const reference = "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF";
const attempt = {
  reference,
  provider: "TRANZAK",
  amountMinor: 12500n,
  currency: "HTG",
};

function signedRequest(event: "payment.success" | "payment.failed", overrides: Record<string, unknown> = {}, signatureOverride?: string, headerEvent?: string) {
  const body = JSON.stringify({
    event,
    data: {
      transaction_id: "17843270387081",
      amount: "125.00",
      currency: "HTG",
      status: event === "payment.success" ? "completed" : "failed",
      reference,
      ...overrides,
    },
  });
  const signature = signatureOverride ?? "valid-signature";
  return new Request("https://soaty.test/api/webhooks/tranzak", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-tranzak-signature": signature,
      "x-tranzak-event": headerEvent ?? event,
    },
    body,
  });
}

describe("Tranzak webhook route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TRANZAK_WEBHOOK_SECRET = secret;
    mocks.findUnique.mockResolvedValue(attempt);
    mocks.settle.mockResolvedValue({ status: "completed", reference });
  });

  it("settles only a valid signed success event matching the local attempt", async () => {
    const response = await POST(signedRequest("payment.success"));
    expect(response.status).toBe(200);
    expect(mocks.settle).toHaveBeenCalledWith({
      reference,
      transactionId: "17843270387081",
      eventId: "payment.success:17843270387081",
      eventType: "payment.success",
      status: "completed",
    });
  });

  it("rejects an oversized webhook body before parsing or settlement", async () => {
    const request = new Request("https://soaty.test/api/webhooks/tranzak", {
      method: "POST",
      headers: { "content-length": "16385" },
      body: "x",
    });
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("does not settle an unknown reference", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(signedRequest("payment.success"));
    expect(response.status).toBe(200);
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("rejects amount or currency mismatches without settlement", async () => {
    const amountResponse = await POST(signedRequest("payment.success", { amount: "124.99" }));
    const currencyResponse = await POST(signedRequest("payment.success", { currency: "USD" }));
    expect(amountResponse.status).toBe(409);
    expect(currencyResponse.status).toBe(409);
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("rejects a success event unless provider status is completed", async () => {
    const response = await POST(signedRequest("payment.success", { status: "processing" }));
    expect(response.status).toBe(409);
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("rejects invalid signatures and mismatched event headers", async () => {
    const invalidSignature = await POST(signedRequest("payment.success", {}, "invalid-signature"));
    const mismatchedHeader = await POST(signedRequest("payment.success", {}, undefined, "payment.failed"));
    expect(invalidSignature.status).toBe(403);
    expect(mismatchedHeader.status).toBe(400);
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("acknowledges a duplicate event returned by the settlement layer", async () => {
    mocks.settle.mockResolvedValue({ status: "completed", reference, duplicateEvent: true });
    const response = await POST(signedRequest("payment.success"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, duplicate: true });
  });

  it("does not misclassify unrelated unique constraint errors as webhook replays", async () => {
    mocks.settle.mockRejectedValue(Object.assign(new Error("Receipt number collision"), { code: "P2002" }));
    const response = await POST(signedRequest("payment.success"));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "WEBHOOK_PROCESSING_FAILED" });
  });

  it("routes a signed failure event to the failed transition", async () => {
    const response = await POST(signedRequest("payment.failed"));
    expect(response.status).toBe(200);
    expect(mocks.settle).toHaveBeenCalledWith(expect.objectContaining({
      reference,
      status: "failed",
      eventType: "payment.failed",
    }));
  });
});
