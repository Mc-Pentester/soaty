import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  compare: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("bcryptjs", () => ({ compare: mocks.compare }));

import { authorizeCredentials } from "@/lib/auth";

function user(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    email: "member@example.test",
    name: "SOATY Member",
    passwordHash: "bcrypt-hash",
    role: "MEMBER",
    active: true,
    emailVerifiedAt: new Date("2026-12-10T12:00:00.000Z"),
    ...overrides,
  };
}

describe("SOATY credentials authentication and email verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue(user());
    mocks.compare.mockResolvedValue(true);
  });

  it("rejects a MEMBER account until its email is verified", async () => {
    mocks.findUnique.mockResolvedValue(user({ emailVerifiedAt: null }));
    await expect(authorizeCredentials({
      email: "MEMBER@example.test",
      password: "valid-password",
    })).rejects.toThrow("EMAIL_NOT_VERIFIED");
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "member@example.test" },
    }));
  });

  it("allows a MEMBER account after email verification", async () => {
    const result = await authorizeCredentials({
      email: "MEMBER@example.test",
      password: "valid-password",
    });
    expect(result).toMatchObject({
      id: "user-1", email: "member@example.test", name: "SOATY Member", role: "MEMBER",
    });
  });

  it("does not require email verification for provisioned staff accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ role: "ADMIN", emailVerifiedAt: null }));
    const result = await authorizeCredentials({
      email: "STAFF@example.test",
      password: "valid-password",
    });
    expect(result).toMatchObject({ id: "user-1", role: "ADMIN" });
  });

  it("rejects inactive accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ active: false }));
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "valid-password",
    })).resolves.toBeNull();
    expect(mocks.compare).not.toHaveBeenCalled();
  });
});
