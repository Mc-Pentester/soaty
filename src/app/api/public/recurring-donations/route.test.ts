import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), identifierRateLimit: vi.fn(), transaction: vi.fn(),
  campaignFindFirst: vi.fn(), recurringCreate: vi.fn(), auditCreate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit, enforceRateLimitByIdentifier: mocks.identifierRateLimit }));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));

import { POST } from "./route";

function request(overrides: Record<string, unknown> = {}) {
  return new Request("https://soaty.test/api/public/recurring-donations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Jean Donor", email: "jean@example.test", phone: "", amount: "125.00",
      currency: "HTG", frequency: "MONTHLY", purpose: "GENERAL", campaignId: "",
      language: "FR", consent: true, website: "", ...overrides,
    }),
  });
}

describe("public recurring donation route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 900 });
    mocks.identifierRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.campaignFindFirst.mockResolvedValue({ id: "campaign-1" });
    mocks.recurringCreate.mockImplementation(async ({ data }) => ({
      id: "recurring-1", reference: data.reference, createdAt: new Date("2026-12-10T12:00:00Z"), nextDueAt: data.nextDueAt,
    }));
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      campaign: { findFirst: mocks.campaignFindFirst },
      recurringDonation: { create: mocks.recurringCreate },
      auditLog: { create: mocks.auditCreate },
    }));
  });

  it("records an explicit recurring pledge without claiming payment", async () => {
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      accepted: true, reference: expect.stringMatching(/^SOATY-REC-/),
      paymentRequired: true, message: "COMMITMENT_RECORDED_PAYMENT_NOT_CHARGED",
    });
    expect(mocks.recurringCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        amountMinor: 12500n, currency: "HTG", frequency: "MONTHLY",
        purpose: "GENERAL", campaignId: null,
      }),
    }));
    expect(mocks.auditCreate).toHaveBeenCalledOnce();
  });

  it("requires explicit consent", async () => {
    const response = await POST(request({ consent: false }));
    expect(response.status).toBe(400);
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });

  it("requires a published program for program sponsorship", async () => {
    mocks.campaignFindFirst.mockResolvedValue(null);
    const response = await POST(request({ purpose: "PROGRAM_SPONSORSHIP", campaignId: "campaign-1" }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "PROGRAM_UNAVAILABLE" });
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });

  it("rejects program sponsorship without a selected program", async () => {
    const response = await POST(request({ purpose: "PROGRAM_SPONSORSHIP", campaignId: "" }));
    expect(response.status).toBe(400);
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });

  it("records an individual sponsorship pledge without assigning a public child profile", async () => {
    const response = await POST(request({ purpose: "INDIVIDUAL_SPONSORSHIP" }));
    expect(response.status).toBe(201);
    expect(mocks.campaignFindFirst).not.toHaveBeenCalled();
    expect(mocks.recurringCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ purpose: "INDIVIDUAL_SPONSORSHIP", campaignId: null, beneficiaryId: undefined }),
    }));
  });

  it("rejects a campaign attached to an individual sponsorship pledge", async () => {
    const response = await POST(request({ purpose: "INDIVIDUAL_SPONSORSHIP", campaignId: "campaign-1" }));
    expect(response.status).toBe(400);
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });

  it("applies an independent donor contact rate limit", async () => {
    mocks.identifierRateLimit.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 120 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });

  it("rejects a missing contact method", async () => {
    const response = await POST(request({ email: "", phone: "" }));
    expect(response.status).toBe(400);
    expect(mocks.recurringCreate).not.toHaveBeenCalled();
  });
});
