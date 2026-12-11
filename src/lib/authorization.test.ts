import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));

import { AuthorizationError, requireRole, requireSuperadmin } from "@/lib/authorization";

describe("database-backed staff authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: "staff-1", role: "ADMIN" } });
    mocks.findUnique.mockResolvedValue({
      id: "staff-1", email: "staff@example.test", name: "Staff",
      role: "ADMIN", active: true,
    });
  });

  it("allows only the SUPERADMIN role through the platform guard", async () => {
    mocks.findUnique.mockResolvedValue({ id: "staff-1", email: "staff@example.test", name: "Staff", role: "SUPERADMIN", active: true });
    await expect(requireSuperadmin()).resolves.toMatchObject({ role: "SUPERADMIN" });
    mocks.findUnique.mockResolvedValue({ id: "staff-1", email: "staff@example.test", name: "Staff", role: "ADMIN", active: true });
    await expect(requireSuperadmin()).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("rejects requests without an authenticated session", async () => {
    mocks.getServerSession.mockResolvedValue(null);
    await expect(requireRole(["ADMIN"])).rejects.toMatchObject({
      name: "AuthorizationError", message: "UNAUTHENTICATED",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a deactivated account even when its JWT still exists", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "staff-1", email: "staff@example.test", name: "Staff",
      role: "ADMIN", active: false,
    });
    await expect(requireRole(["ADMIN"])).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("uses the current database role instead of a stale JWT role", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "staff-1", email: "staff@example.test", name: "Staff",
      role: "COLLECTOR", active: true,
    });
    await expect(requireRole(["ADMIN"])).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("returns the current active staff record when its database role is allowed", async () => {
    await expect(requireRole(["ADMIN"])).resolves.toMatchObject({
      id: "staff-1", role: "ADMIN", active: true,
    });
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "staff-1" },
    }));
  });
});
