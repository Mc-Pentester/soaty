import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), transaction: vi.fn(), campaignFindFirst: vi.fn(),
  intentCreate: vi.fn(), auditCreate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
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

  it("rejects invalid amounts before writing", async () => {
    const response = await POST(request({ amount: "0.50" }));
    expect(response.status).toBe(400);
    expect(mocks.intentCreate).not.toHaveBeenCalled();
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
