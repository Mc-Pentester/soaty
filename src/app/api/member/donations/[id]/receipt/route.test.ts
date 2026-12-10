import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireRole: vi.fn(), findFirst: vi.fn(), AuthError: class extends Error {} }));
vi.mock("@/lib/authorization", () => ({
  AuthorizationError: mocks.AuthError,
  requireRole: mocks.requireRole,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { donation: { findFirst: mocks.findFirst } } }));

import { GET } from "./route";

function request(id = "donation-1") {
  return GET(new Request(`https://soaty.test/api/member/donations/${id}/receipt`), {
    params: Promise.resolve({ id }),
  });
}

describe("member receipt access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({ id: "member-1", email: "member@example.test", role: "MEMBER" });
  });

  it("requires a MEMBER session", async () => {
    mocks.requireRole.mockRejectedValue(new mocks.AuthError("UNAUTHENTICATED"));
    const response = await request();
    expect(response.status).toBe(401);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("scopes the donation lookup to the verified member email", async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await request("someone-elses-donation");
    expect(response.status).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "someone-elses-donation", donor: { is: { email: { equals: "member@example.test", mode: "insensitive" } } } },
    }));
  });

  it("does not issue a receipt for a donation that is not validated", async () => {
    mocks.findFirst.mockResolvedValue({
      status: "PENDING", finalReceiptNumber: null, receiptIssuedAt: null,
    });
    const response = await request();
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "RECEIPT_NOT_ISSUED" });
  });
});
