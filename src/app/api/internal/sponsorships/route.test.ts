import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  beneficiaryFindMany: vi.fn(), beneficiaryCount: vi.fn(), beneficiaryFindFirst: vi.fn(),
  recurringFindMany: vi.fn(), recurringCount: vi.fn(), recurringFindUnique: vi.fn(), recurringUpdate: vi.fn(),
  intentFindMany: vi.fn(), intentCount: vi.fn(),
  donationFindMany: vi.fn(), donationCount: vi.fn(), donationGroupBy: vi.fn(),
  auditCreate: vi.fn(), transaction: vi.fn(),
}));

vi.mock("@/lib/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/request-json", () => ({
  InvalidJsonBodyError: class InvalidJsonBodyError extends Error {},
  parseJsonBody: (request: Request) => request.json(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    beneficiary: { findMany: mocks.beneficiaryFindMany, count: mocks.beneficiaryCount },
    recurringDonation: { findMany: mocks.recurringFindMany, count: mocks.recurringCount },
    donationIntent: { findMany: mocks.intentFindMany, count: mocks.intentCount },
    donation: { findMany: mocks.donationFindMany, count: mocks.donationCount, groupBy: mocks.donationGroupBy },
    $transaction: mocks.transaction,
  },
}));

import { GET, PATCH } from "./route";

describe("internal sponsorship route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
    mocks.beneficiaryFindMany.mockResolvedValue([]);
    mocks.beneficiaryCount.mockResolvedValue(0);
    mocks.recurringFindMany.mockResolvedValue([]);
    mocks.recurringCount.mockResolvedValue(0);
    mocks.intentFindMany.mockResolvedValue([]);
    mocks.intentCount.mockResolvedValue(0);
    mocks.donationFindMany.mockResolvedValue([]);
    mocks.donationCount.mockResolvedValue(0);
    mocks.donationGroupBy.mockResolvedValue([]);
    mocks.auditCreate.mockResolvedValue({});
  });

  it("requires read permission and includes assigned beneficiaries outside the current beneficiary page", async () => {
    const assigned = { id: "beneficiary-page-9", reference: "BEN-009", name: "Child Nine", ageBand: "AGE_10_14" };
    mocks.recurringFindMany.mockResolvedValue([{
      id: "commitment-1", reference: "SOATY-REC-1", name: "Sponsor", email: null, phone: null,
      amountMinor: 2500n, currency: "HTG", frequency: "MONTHLY", status: "ACTIVE",
      nextDueAt: new Date("2026-12-21T00:00:00Z"), createdAt: new Date("2026-12-20T00:00:00Z"),
      beneficiary: assigned,
    }]);

    const response = await GET(new Request("https://soaty.test/api/internal/sponsorships?beneficiariesPage=1&commitmentsPage=1"));
    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("sponsorships:read");
    expect(await response.json()).toMatchObject({
      assignmentBeneficiaries: [assigned],
      commitments: [{ beneficiary: assigned }],
    });
  });

  it("assigns an active beneficiary to an individual sponsorship commitment and audits the change", async () => {
    const tx = {
      beneficiary: { findFirst: mocks.beneficiaryFindFirst },
      recurringDonation: { findUnique: mocks.recurringFindUnique, update: mocks.recurringUpdate },
      donationIntent: { findUnique: vi.fn(), update: vi.fn() },
      donation: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      auditLog: { create: mocks.auditCreate },
    };
    mocks.beneficiaryFindFirst.mockResolvedValue({ id: "beneficiary-1", reference: "BEN-001" });
    mocks.recurringFindUnique.mockResolvedValue({
      id: "commitment-1", purpose: "INDIVIDUAL_SPONSORSHIP", status: "ACTIVE", beneficiaryId: null,
    });
    mocks.recurringUpdate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx));

    const response = await PATCH(new Request("https://soaty.test/api/internal/sponsorships", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "COMMITMENT", targetId: "commitment-1", beneficiaryId: "beneficiary-1" }),
    }));

    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("sponsorships:manage");
    expect(mocks.recurringUpdate).toHaveBeenCalledWith({
      where: { id: "commitment-1" }, data: { beneficiaryId: "beneficiary-1" },
    });
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        entityType: "RecurringDonation",
        before: { beneficiaryId: null },
        after: { beneficiaryId: "beneficiary-1", assignmentType: "INDIVIDUAL_SPONSORSHIP" },
      }),
    }));
  });
});
