import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), identifierRateLimit: vi.fn(), transaction: vi.fn(), campaignFindFirst: vi.fn(),
  intentCreate: vi.fn(), auditCreate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit, enforceRateLimitByIdentifier: mocks.identifierRateLimit }));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));

import { POST } from "./route";

function request(overrides: Record<string, unknown> = {}) {
  return new Request("https://soaty.test/api/public/donation-intents", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Jean Donor", email: "jean@example.test", phone: "", amount: "125.00",
      currency: "HTG", campaignId: "", message: "", website: "", ...overrides,
    }),
  });
}

describe("public donation intent route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 900 });
    mocks.identifierRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.campaignFindFirst.mockResolvedValue({ id: "campaign-1" });
    mocks.intentCreate.mockResolvedValue({ id: "intent-1", reference: "SOATY-INT-123", createdAt: new Date("2026-12-09T12:00:00Z") });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      campaign: { findFirst: mocks.campaignFindFirst },
      donationIntent: { create: mocks.intentCreate },
      auditLog: { create: mocks.auditCreate },
    }));
  });

  it("persists a valid intention and returns a reference without claiming payment", async () => {
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ accepted: true, reference: "SOATY-INT-123" });
    expect(mocks.intentCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ amountMinor: 12500n, currency: "HTG" }),
    }));
  });



  it("records an individual sponsorship request without exposing or selecting a child", async () => {
    const response = await POST(request({ purpose: "INDIVIDUAL_SPONSORSHIP" }));
    expect(response.status).toBe(201);
    expect(mocks.campaignFindFirst).not.toHaveBeenCalled();
    expect(mocks.intentCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ purpose: "INDIVIDUAL_SPONSORSHIP", campaignId: null }),
    }));
  });

  it("rejects an individual sponsorship request that also selects a campaign", async () => {
    const response = await POST(request({ purpose: "INDIVIDUAL_SPONSORSHIP", campaignId: "campaign-1" }));
    expect(response.status).toBe(400);
    expect(mocks.intentCreate).not.toHaveBeenCalled();
  });

  it("applies an independent rate limit to a donor email", async () => {
    mocks.identifierRateLimit.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 120 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(mocks.intentCreate).not.toHaveBeenCalled();
    expect(mocks.identifierRateLimit).toHaveBeenCalledWith(
      "public-donation-intent-email", "jean@example.test", 5, 60 * 60 * 1000,
    );
  });

  it("normalizes a donor phone before applying its independent rate limit", async () => {
    const response = await POST(request({ email: "", phone: "+509 (37) 00-12-34" }));
    expect(response.status).toBe(201);
    expect(mocks.identifierRateLimit).toHaveBeenCalledWith(
      "public-donation-intent-phone", "+50937001234", 5, 60 * 60 * 1000,
    );
  });

  it("rejects invalid amounts before writing", async () => {
    const response = await POST(request({ amount: "0.50" }));
    expect(response.status).toBe(400);
    expect(mocks.intentCreate).not.toHaveBeenCalled();
  });

  it("keeps future-start campaigns unavailable for donation intents", async () => {
    mocks.campaignFindFirst.mockResolvedValue(null);
    const response = await POST(request({ campaignId: "campaign-1" }));
    expect(response.status).toBe(409);
    const query = mocks.campaignFindFirst.mock.calls[0][0] as {
      where: { AND: Array<{ OR: Array<Record<string, unknown>> }> };
    };
    const startConditions = query.where.AND[0].OR;
    expect(startConditions).toContainEqual({ startsAt: null });
    expect(startConditions).toContainEqual({ startsAt: { lte: expect.any(Date) } });
  });

  it("rejects unavailable campaigns", async () => {
    mocks.campaignFindFirst.mockResolvedValue(null);
    const response = await POST(request({ campaignId: "campaign-1" }));
    expect(response.status).toBe(409);
    expect(mocks.intentCreate).not.toHaveBeenCalled();
  });

  it("returns a server error for unexpected database failures", async () => {
    mocks.transaction.mockRejectedValue(new Error("database unavailable"));
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "INTERNAL_ERROR" });
  });

  it("reports database uniqueness conflicts as conflicts, not validation errors", async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002", clientVersion: "6.19.3",
    });
    mocks.transaction.mockRejectedValue(conflict);
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "REQUEST_CONFLICT" });
  });
});
