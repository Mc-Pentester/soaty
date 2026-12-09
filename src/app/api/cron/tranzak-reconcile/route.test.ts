import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(), executeRaw: vi.fn(), retrieveByReference: vi.fn(),
  retrieveById: vi.fn(), verify: vi.fn(), settle: vi.fn(), failUnmatched: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { paymentAttempt: { findMany: mocks.findMany }, $executeRaw: mocks.executeRaw },
}));
vi.mock("@/lib/tranzak", () => ({
  retrieveTranzakPayment: mocks.retrieveById,
  retrieveTranzakPaymentByReference: mocks.retrieveByReference,
  verifyTranzakPayment: mocks.verify,
  TranzakError: class TranzakError extends Error {},
}));
vi.mock("@/lib/payment-settlement", () => ({
  settleTranzakAttempt: mocks.settle, failUnmatchedTranzakAttempt: mocks.failUnmatched,
}));
import { GET } from "./route";

const secret = "reconciliation-secret-".padEnd(40, "x");
const attempt = {
  reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF",
  providerTransactionId: null, amountMinor: 12500n, currency: "HTG",
};
const request = () => new Request("https://soaty.test/api/cron/tranzak-reconcile", {
  headers: { authorization: "Bearer " + secret },
});

describe("Tranzak timeout reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PAYMENT_RECONCILIATION_SECRET = secret;
    mocks.findMany.mockResolvedValue([attempt]);
    mocks.executeRaw.mockResolvedValue(0);
    mocks.retrieveByReference.mockResolvedValue({
      transactionId: "provider-tx-1", reference: attempt.reference,
      amountMinor: 12500n, currency: "HTG", status: "completed",
    });
    mocks.verify.mockResolvedValue("completed");
    mocks.settle.mockResolvedValue({ status: "completed" });
    mocks.failUnmatched.mockResolvedValue(false);
  });

  it("recovers a timed-out checkout from the provider and settles the verified success", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ checked: 1, completed: 1, failed: 0, deferred: 0 });
    expect(mocks.retrieveByReference).toHaveBeenCalledWith(attempt.reference);
    expect(mocks.verify).toHaveBeenCalledWith("provider-tx-1");
    expect(mocks.settle).toHaveBeenCalledWith({
      reference: attempt.reference, transactionId: "provider-tx-1",
      eventId: "reconcile:provider-tx-1:completed", eventType: "payment.reconciled", status: "completed",
    });
  });

  it("does not settle a provider transaction that is still processing", async () => {
    mocks.retrieveByReference.mockResolvedValue({
      transactionId: "provider-tx-1", reference: attempt.reference,
      amountMinor: 12500n, currency: "HTG", status: "processing",
    });
    mocks.verify.mockResolvedValue("processing");
    const response = await GET(request());
    expect(await response.json()).toMatchObject({ checked: 1, completed: 0, failed: 0, deferred: 1 });
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("does not settle a provider response with a mismatched amount", async () => {
    mocks.retrieveByReference.mockResolvedValue({
      transactionId: "provider-tx-1", reference: attempt.reference,
      amountMinor: 12499n, currency: "HTG", status: "completed",
    });
    const response = await GET(request());
    expect(await response.json()).toMatchObject({ completed: 0, deferred: 1 });
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.settle).not.toHaveBeenCalled();
  });

  it("keeps an unresolved create attempt pending when lookup by reference returns 404", async () => {
    const { TranzakError } = await import("@/lib/tranzak");
    mocks.retrieveByReference.mockRejectedValue(new TranzakError("TRANZAK_REQUEST_FAILED_404"));
    const response = await GET(request());
    expect(await response.json()).toMatchObject({ checked: 1, completed: 0, failed: 0, deferred: 1 });
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.settle).not.toHaveBeenCalled();
    expect(mocks.failUnmatched).not.toHaveBeenCalled();
  });
});
