import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  beneficiaryFindMany: vi.fn(), beneficiaryCount: vi.fn(), beneficiaryFindFirst: vi.fn(),
  recurringFindMany: vi.fn(), recurringCount: vi.fn(), recurringFindUnique: vi.fn(), recurringUpdate: vi.fn(),
  intentFindMany: vi.fn(), intentCount: vi.fn(), intentFindUnique: vi.fn(), intentUpdate: vi.fn(),
  donationFindMany: vi.fn(), donationCount: vi.fn(), donationGroupBy: vi.fn(),
  donationFindUnique: vi.fn(), donationUpdate: vi.fn(), donationUpdateMany: vi.fn(),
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

import { AuthorizationError } from "@/lib/authorization";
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

  const transaction = (tx: Record<string, unknown>) => {
    mocks.transaction.mockImplementation(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx));
  };

  const txBase = () => ({
    beneficiary: { findFirst: mocks.beneficiaryFindFirst },
    recurringDonation: { findUnique: mocks.recurringFindUnique, update: mocks.recurringUpdate },
    donationIntent: { findUnique: mocks.intentFindUnique, update: mocks.intentUpdate },
    donation: { findUnique: mocks.donationFindUnique, update: mocks.donationUpdate, updateMany: mocks.donationUpdateMany },
    auditLog: { create: mocks.auditCreate },
  });

  const patch = (targetType: "COMMITMENT" | "INTENT" | "DONATION", targetId: string, beneficiaryId: string | null) =>
    PATCH(new Request("https://soaty.test/api/internal/sponsorships", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType, targetId, beneficiaryId }),
    }));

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

  it("excludes cancelled commitments and closed intents from assignment queues and counts", async () => {
    await GET(new Request("https://soaty.test/api/internal/sponsorships"));
    expect(mocks.recurringFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: "CANCELLED" } },
    }));
    expect(mocks.recurringCount).toHaveBeenCalledWith({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: "CANCELLED" } },
    });
    expect(mocks.intentFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: "CLOSED" } },
    }));
    expect(mocks.intentCount).toHaveBeenCalledWith({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", status: { not: "CLOSED" } },
    });
    expect(mocks.recurringCount).toHaveBeenCalledWith({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", beneficiaryId: null, status: { not: "CANCELLED" } },
    });
    expect(mocks.intentCount).toHaveBeenCalledWith({
      where: { purpose: "INDIVIDUAL_SPONSORSHIP", beneficiaryId: null, status: { not: "CLOSED" } },
    });
  });

  it("assigns an active beneficiary to a commitment and audits the change", async () => {
    const tx = txBase();
    mocks.beneficiaryFindFirst.mockResolvedValue({ id: "beneficiary-1", reference: "BEN-001" });
    mocks.recurringFindUnique.mockResolvedValue({
      id: "commitment-1", purpose: "INDIVIDUAL_SPONSORSHIP", status: "ACTIVE", beneficiaryId: null,
    });
    mocks.recurringUpdate.mockResolvedValue({});
    transaction(tx);

    const response = await patch("COMMITMENT", "commitment-1", "beneficiary-1");
    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("sponsorships:manage");
    expect(mocks.recurringUpdate).toHaveBeenCalledWith({
      where: { id: "commitment-1" }, data: { beneficiaryId: "beneficiary-1" },
    });
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ entityType: "RecurringDonation", before: { beneficiaryId: null },
        after: { beneficiaryId: "beneficiary-1", assignmentType: "INDIVIDUAL_SPONSORSHIP" } }),
    }));
  });

  it("propagates an intent assignment to its already-created donations and audits each update", async () => {
    const tx = txBase();
    mocks.beneficiaryFindFirst.mockResolvedValue({ id: "beneficiary-2", reference: "BEN-002" });
    mocks.intentFindUnique.mockResolvedValue({
      id: "intent-1", purpose: "INDIVIDUAL_SPONSORSHIP", status: "OPEN", beneficiaryId: null,
      paymentAttempts: [{ donation: { id: "donation-paid-1", beneficiaryId: null } }],
    });
    mocks.intentUpdate.mockResolvedValue({});
    mocks.donationUpdateMany.mockResolvedValue({ count: 1 });
    transaction(tx);

    const response = await patch("INTENT", "intent-1", "beneficiary-2");
    expect(response.status).toBe(200);
    expect(mocks.intentUpdate).toHaveBeenCalledWith({
      where: { id: "intent-1" }, data: { beneficiaryId: "beneficiary-2" },
    });
    expect(mocks.donationUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: ["donation-paid-1"] } }, data: { beneficiaryId: "beneficiary-2" },
    });
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ entityType: "Donation", entityId: "donation-paid-1",
        before: { beneficiaryId: null },
        after: { beneficiaryId: "beneficiary-2", assignmentType: "INDIVIDUAL_SPONSORSHIP", sourceIntentId: "intent-1" } }),
    }));
  });

  it("assigns a manually recorded sponsorship donation and audits the change", async () => {
    const tx = txBase();
    mocks.beneficiaryFindFirst.mockResolvedValue({ id: "beneficiary-3", reference: "BEN-003" });
    mocks.donationFindUnique.mockResolvedValue({
      id: "donation-manual-1", purpose: "INDIVIDUAL_SPONSORSHIP", status: "PENDING", beneficiaryId: null,
    });
    mocks.donationUpdate.mockResolvedValue({});
    transaction(tx);

    const response = await patch("DONATION", "donation-manual-1", "beneficiary-3");
    expect(response.status).toBe(200);
    expect(mocks.donationUpdate).toHaveBeenCalledWith({
      where: { id: "donation-manual-1" }, data: { beneficiaryId: "beneficiary-3" },
    });
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ entityType: "Donation", entityId: "donation-manual-1",
        before: { beneficiaryId: null },
        after: { beneficiaryId: "beneficiary-3", assignmentType: "INDIVIDUAL_SPONSORSHIP" } }),
    }));
  });

  it("rejects an inactive beneficiary before changing the target", async () => {
    const tx = txBase();
    mocks.beneficiaryFindFirst.mockResolvedValue(null);
    transaction(tx);

    const response = await patch("COMMITMENT", "commitment-1", "inactive-beneficiary");
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "BENEFICIARY_UNAVAILABLE" });
    expect(mocks.recurringUpdate).not.toHaveBeenCalled();
  });

  it("rejects callers without sponsorship management permission", async () => {
    mocks.requirePermission.mockRejectedValue(new AuthorizationError("FORBIDDEN"));
    const response = await patch("DONATION", "donation-1", "beneficiary-1");
    expect(response.status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
