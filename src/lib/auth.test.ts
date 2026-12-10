import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CredentialsConfig } from "next-auth/providers/credentials";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  compare: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("bcryptjs", () => ({ compare: mocks.compare }));

import { authOptions } from "@/lib/auth";

const credentialsProvider = authOptions.providers[0] as unknown as CredentialsConfig;
const authorize = credentialsProvider.authorize!;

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
    await expect(authorize({ email: "MEMBER@example.test", password: "valid-password" }, {} as never))
      .rejects.toThrow("EMAIL_NOT_VERIFIED");
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "member@example.test" },
    }));
  });

  it("allows a MEMBER account after email verification", async () => {
    const result = await authorize({ email: "MEMBER@example.test", password: "valid-password" }, {} as never);
    expect(result).toMatchObject({
      id: "user-1", email: "member@example.test", name: "SOATY Member", role: "MEMBER",
    });
  });

  it("does not require email verification for provisioned staff accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ role: "ADMIN", emailVerifiedAt: null }));
    const result = await authorize({ email: "STAFF@example.test", password: "valid-password" }, {} as never);
    expect(result).toMatchObject({ id: "user-1", role: "ADMIN" });
  });

  it("rejects inactive accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ active: false }));
    await expect(authorize({ email: "member@example.test", password: "valid-password" }, {} as never))
      .resolves.toBeNull();
    expect(mocks.compare).not.toHaveBeenCalled();
  });
});
