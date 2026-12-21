import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  donationCreate: vi.fn(),
  refundCaseUpsert: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { settleTranzakAttempt } from "./payment-settlement";

const reference = "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF";
const transactionId = "17843270387081";
const attempt = {
  id: "attempt-1",
  reference,
  provider: "TRANZAK",
  status: "PENDING",
  amountMinor: 12500n,
  currency: "HTG",
  donationIntentId: "intent-1",
  donationIntent: {
    id: "intent-1",
    name: "Donor",
    email: "donor@example.test",
    phone: null,
    campaignId: null,
    beneficiaryId: null as string | null,
    purpose: "GENERAL" as string,
    status: "OPEN",
  },
};

describe("Tranzak payment settlement state transitions", () => {
  let status: string;
  let eventIds: Set<string>;
  let siblingCompleted: boolean;
  let attemptFailureReason: string | null;
  let attemptUpdate: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    attempt.donationIntent.purpose = "GENERAL";
    attempt.donationIntent.beneficiaryId = null;
    vi.clearAllMocks();
    mocks.refundCaseUpsert.mockResolvedValue({ id: "refund-case-1", status: "PENDING_REVIEW" });
    status = "PENDING";
    eventIds = new Set();
    siblingCompleted = false;
    attemptFailureReason = null;
    attemptUpdate = vi.fn(async ({ data }) => {
      status = data.status;
      attemptFailureReason = data.failureReason ?? null;
    });
    const tx = {
      $queryRaw: vi.fn(async (query: TemplateStringsArray, eventId?: string) => {
        if (!query.join("").includes('INSERT INTO "ProviderWebhookEvent"')) return [];
        const id = String(eventId);
        if (eventIds.has(id)) return [];
        eventIds.add(id);
        return [{ id }];
      }),
      paymentAttempt: {
        findUnique: vi.fn(async (args: { include?: unknown }) =>
          args.include ? attempt : { ...attempt, status }),
        findFirst: vi.fn(async () => siblingCompleted ? { id: "attempt-prior", reference: "SOATY-PAY-PRIOR" } : null),
        update: attemptUpdate,
      },
      providerWebhookEvent: {},
      donation: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: mocks.donationCreate.mockResolvedValue({ id: "donation-1" }),
      },
      donor: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "donor-1" }),
      },
      donationIntent: { findUniqueOrThrow: vi.fn().mockResolvedValue(attempt.donationIntent), update: vi.fn() },
      refundCase: { findUnique: vi.fn().mockResolvedValue(null), upsert: mocks.refundCaseUpsert },
      auditLog: { create: vi.fn() },
    };
    mocks.transaction.mockImplementation(async (callback: (client: unknown) => Promise<unknown>) => callback(tx));
  });

  const settle = (eventId: string, eventType: string, paymentStatus: "completed" | "failed") =>
    settleTranzakAttempt({ reference, transactionId, eventId, eventType, status: paymentStatus });

  it("allows a late verified success to recover a previously failed attempt", async () => {
    await settle("failed:" + transactionId, "payment.failed", "failed");
    expect(status).toBe("FAILED");
    await settle("success:" + transactionId, "payment.success", "completed");
    expect(status).toBe("COMPLETED");
    expect(mocks.donationCreate).toHaveBeenCalledTimes(1);
  });

  it("copies the private beneficiary allocation to the confirmed donation", async () => {
    attempt.donationIntent.purpose = "INDIVIDUAL_SPONSORSHIP";
    attempt.donationIntent.beneficiaryId = "beneficiary-1";
    await settle("sponsored-success:" + transactionId, "payment.success", "completed");
    expect(mocks.donationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        purpose: "INDIVIDUAL_SPONSORSHIP",
        beneficiaryId: "beneficiary-1",
      }),
    }));
  });

  it("never downgrades a completed payment when a late failure arrives", async () => {
    await settle("success:" + transactionId, "payment.success", "completed");
    await settle("failed:" + transactionId, "payment.failed", "failed");
    expect(status).toBe("COMPLETED");
    expect(mocks.donationCreate).toHaveBeenCalledTimes(1);
  });

  it("deduplicates the same provider event and creates at most one donation", async () => {
    await settle("success:" + transactionId, "payment.success", "completed");
    const replay = await settle("success:" + transactionId, "payment.success", "completed");
    expect(replay).toMatchObject({ duplicateEvent: true });
    expect(eventIds.size).toBe(1);
    expect(mocks.donationCreate).toHaveBeenCalledTimes(1);
  });

  it("does not create a second donation when an earlier attempt already completed", async () => {
    siblingCompleted = true;
    const result = await settle("second-success:" + transactionId, "payment.success", "completed");
    expect(result).toMatchObject({ duplicatePayment: true });
    expect(status).toBe("COMPLETED");
    expect(attemptFailureReason).toBe("DUPLICATE_PAYMENT_REQUIRES_REFUND");
    expect(mocks.donationCreate).not.toHaveBeenCalled();
    expect(attemptUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ failureReason: "DUPLICATE_PAYMENT_REQUIRES_REFUND" }),
    }));
    expect(mocks.refundCaseUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { paymentAttemptId: "attempt-1" },
      create: expect.objectContaining({
        duplicateOfAttemptId: "attempt-prior",
        providerTransactionId: transactionId,
        status: "PENDING_REVIEW",
      }),
    }));
  });
});
