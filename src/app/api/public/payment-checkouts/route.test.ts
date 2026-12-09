import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  intentFindUnique: vi.fn(), transaction: vi.fn(), attemptFindFirst: vi.fn(),
  attemptCreate: vi.fn(), attemptUpdateMany: vi.fn(), providerCreate: vi.fn(),
  rateLimit: vi.fn(), assertLive: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { donationIntent: { findUnique: mocks.intentFindUnique }, paymentAttempt: { updateMany: mocks.attemptUpdateMany }, $transaction: mocks.transaction },
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/tranzak", () => ({
  assertTranzakLiveConfig: mocks.assertLive,
  createTranzakPayment: mocks.providerCreate,
  TranzakError: class TranzakError extends Error {},
}));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));

import { POST } from "./route";

const intent = {
  id: "intent-1", reference: "SOATY-INT-0123456789", status: "OPEN", currency: "HTG",
  amountMinor: 12500n, name: "Donor", email: "donor@example.test", phone: null, campaign: null,
};
const activeAttempt = {
  id: "attempt-1", reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF",
  paymentMethod: "MONCASH", paymentUrl: null,
};
function request() {
  return new Request("https://soaty.test/api/public/payment-checkouts", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ reference: intent.reference, method: "MONCASH" }),
  });
}

describe("public Tranzak checkout concurrency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activeAttempt.id = "attempt-1";
    mocks.intentFindUnique.mockResolvedValue(intent);
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 900 });
    mocks.assertLive.mockImplementation(() => undefined);
    mocks.attemptFindFirst.mockImplementation(async () => activeAttempt.id === "created" ? activeAttempt : null);
    mocks.attemptCreate.mockImplementation(async () => { activeAttempt.id = "created"; return activeAttempt; });
    mocks.attemptUpdateMany.mockResolvedValue({ count: 1 });
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      donationIntent: { findUnique: vi.fn().mockResolvedValue({ status: "OPEN" }) },
      paymentAttempt: { findFirst: mocks.attemptFindFirst, create: mocks.attemptCreate },
    }));
  });

  it("creates one provider checkout when two requests race on the same intent", async () => {
    let release!: (value: { transactionId: string; amountMinor: bigint; currency: "HTG"; paymentUrl: string }) => void;
    let started!: () => void;
    const providerStarted = new Promise<void>(resolve => { started = resolve; });
    mocks.providerCreate.mockImplementation(() => {
      started();
      return new Promise(resolve => { release = resolve; });
    });

    const first = POST(request());
    await providerStarted;
    const secondResponse = await POST(request());
    expect(secondResponse.status).toBe(409);
    expect(await secondResponse.json()).toEqual({ error: "CHECKOUT_IN_PROGRESS" });
    expect(mocks.attemptCreate).toHaveBeenCalledTimes(1);
    expect(mocks.providerCreate).toHaveBeenCalledTimes(1);

    release({ transactionId: "provider-tx-1", amountMinor: 12500n, currency: "HTG",
      paymentUrl: "https://payments.tranzak.co/checkout/abc" });
    expect((await first).status).toBe(201);
    expect(mocks.attemptUpdateMany).toHaveBeenCalledTimes(1);
  });
});
