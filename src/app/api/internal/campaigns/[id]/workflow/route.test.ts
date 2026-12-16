import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  transaction: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  auditCreate: vi.fn(),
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
  prisma: { $transaction: mocks.transaction },
}));

import { POST } from "./route";

const campaign = {
  id: "campaign-1",
  createdById: "manager-a",
  status: "PENDING_APPROVAL",
  active: false,
  featured: false,
  approvedAt: null,
  targetMinor: 15000000n,
};

function request(body: unknown) {
  return new Request("http://localhost/api/internal/campaigns/campaign-1/workflow", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function invoke(body: unknown) {
  return POST(request(body), { params: Promise.resolve({ id: "campaign-1" }) });
}

describe("campaign workflow API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requirePermission.mockResolvedValue({
      id: "reviewer-1",
      role: "ADMIN",
      active: true,
    });
    mocks.findUnique.mockResolvedValue({ ...campaign });
    mocks.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...campaign,
      ...data,
    }));
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
      callback({
        campaign: {
          findUnique: mocks.findUnique,
          update: mocks.update,
        },
        auditLog: { create: mocks.auditCreate },
      }),
    );
  });

  it("requires a non-empty reason before requesting changes", async () => {
    const response = await invoke({ action: "request_changes", reason: "   " });

    expect(response.status).toBe(400);
    expect(mocks.requirePermission).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("records a correction request and its reason", async () => {
    const response = await invoke({
      action: "request_changes",
      reason: "Préciser le budget et le calendrier.",
    });

    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("campaigns:approve");
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "campaign-1" },
      data: expect.objectContaining({
        status: "CHANGES_REQUESTED",
        rejectionReason: "Préciser le budget et le calendrier.",
      }),
    }));
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: "UPDATE",
        entityType: "Campaign",
        actorId: "reviewer-1",
        reason: "Préciser le budget et le calendrier.",
      }),
    }));
  });

  it("rejects a campaign permanently and disables it", async () => {
    const response = await invoke({
      action: "reject",
      reason: "Le dossier ne répond pas aux critères.",
    });

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: "REJECTED",
        active: false,
        rejectionReason: "Le dossier ne répond pas aux critères.",
      }),
    }));
  });

  it("prevents a project manager from submitting another manager's campaign", async () => {
    mocks.requirePermission.mockResolvedValue({
      id: "manager-b",
      role: "PROJECT_MANAGER",
      active: true,
    });
    mocks.findUnique.mockResolvedValue({
      ...campaign,
      status: "CHANGES_REQUESTED",
      createdById: "manager-a",
    });

    const response = await invoke({ action: "submit" });

    expect(response.status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("allows the owner to resubmit a campaign returned for corrections", async () => {
    mocks.requirePermission.mockResolvedValue({
      id: "manager-a",
      role: "PROJECT_MANAGER",
      active: true,
    });
    mocks.findUnique.mockResolvedValue({
      ...campaign,
      status: "CHANGES_REQUESTED",
      rejectionReason: "Ajouter le budget détaillé.",
    });

    const response = await invoke({ action: "submit" });

    expect(response.status).toBe(200);
    expect(mocks.requirePermission).toHaveBeenCalledWith("campaigns:submit");
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: "PENDING_APPROVAL",
        rejectionReason: null,
      }),
    }));
  });

  it("returns a conflict when a workflow action is invalid for the current state", async () => {
    mocks.findUnique.mockResolvedValue({ ...campaign, status: "REJECTED" });

    const response = await invoke({ action: "approve" });

    expect(response.status).toBe(409);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
