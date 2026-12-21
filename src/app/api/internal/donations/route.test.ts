import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(), transaction: vi.fn(), campaignFindUnique: vi.fn(),
  donationCreate: vi.fn(), auditCreate: vi.fn(),
}));

vi.mock("@/lib/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/request-json", () => ({
  InvalidJsonBodyError: class InvalidJsonBodyError extends Error {},
  parseJsonBody: (request: Request) => request.json(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));

import { POST } from "./route";

function request(overrides: Record<string, unknown> = {}) {
  return new Request("https://soaty.test/api/internal/donations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ amount: "125.00", currency: "HTG", channel: "FIELD", ...overrides }),
  });
}

describe("internal donation creation purpose", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
    mocks.campaignFindUnique.mockResolvedValue({ active: true, status: "PUBLISHED", targetCurrency: "HTG" });
    mocks.donationCreate.mockResolvedValue({
      id: "donation-1", receiptNumber: "SOATY-TMP-1", finalReceiptNumber: null, receiptIssuedAt: null,
      amountMinor: 12500n, currency: "HTG", purpose: "CAMPAIGN", channel: "FIELD", status: "PENDING",
      createdAt: new Date("2026-12-21T12:00:00Z"), validatedAt: null, donor: null, campaign: null,
    });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      campaign: { findUnique: mocks.campaignFindUnique },
      donation: { create: mocks.donationCreate },
      auditLog: { create: mocks.auditCreate },
    }));
  });

  it("defaults to CAMPAIGN when a campaign is selected", async () => {
    const response = await POST(request({ campaignId: "campaign-1" }));
    expect(response.status).toBe(201);
    expect(mocks.donationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ campaignId: "campaign-1", purpose: "CAMPAIGN" }),
    }));
  });

  it("defaults to GENERAL when no campaign is selected", async () => {
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(mocks.donationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ campaignId: null, purpose: "GENERAL" }),
    }));
  });

  it.each(["GENERAL", "INDIVIDUAL_SPONSORSHIP"] as const)(
    "rejects purpose %s when a campaign is selected",
    async purpose => {
      const response = await POST(request({ campaignId: "campaign-1", purpose }));
      expect(response.status).toBe(400);
      expect(mocks.donationCreate).not.toHaveBeenCalled();
    },
  );

  it.each(["CAMPAIGN", "PROGRAM_SPONSORSHIP"] as const)(
    "rejects purpose %s when no campaign is selected",
    async purpose => {
      const response = await POST(request({ purpose }));
      expect(response.status).toBe(400);
      expect(mocks.donationCreate).not.toHaveBeenCalled();
    },
  );

  it("allows an explicitly selected program sponsorship campaign", async () => {
    const response = await POST(request({ campaignId: "campaign-1", purpose: "PROGRAM_SPONSORSHIP" }));
    expect(response.status).toBe(201);
    expect(mocks.donationCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ campaignId: "campaign-1", purpose: "PROGRAM_SPONSORSHIP" }),
    }));
  });
});
