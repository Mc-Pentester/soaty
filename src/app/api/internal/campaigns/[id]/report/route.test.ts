import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/authorization";

const mocks = vi.hoisted(() => ({ requireRole: vi.fn() }));

vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireRole: mocks.requireRole };
});
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { GET } from "./route";

describe("campaign financial report authorization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("denies project managers because campaign ownership is not modeled yet", async () => {
    mocks.requireRole.mockRejectedValue(new AuthorizationError());
    const response = await GET(
      new Request("https://soaty.test/api/internal/campaigns/campaign-1/report"),
      { params: Promise.resolve({ id: "campaign-1" }) },
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "FORBIDDEN" });
    expect(mocks.requireRole).toHaveBeenCalledWith(["ADMIN", "TREASURER"]);
  });

  it("returns unauthorized when no authenticated user is present", async () => {
    mocks.requireRole.mockRejectedValue(new AuthorizationError("UNAUTHENTICATED"));
    const response = await GET(
      new Request("https://soaty.test/api/internal/campaigns/campaign-1/report"),
      { params: Promise.resolve({ id: "campaign-1" }) },
    );
    expect(response.status).toBe(401);
  });
});
