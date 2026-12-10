import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  compare: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("bcryptjs", () => ({ compare: mocks.compare }));

import { authorizeCredentials, refreshSessionToken } from "@/lib/auth";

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

describe("JWT session revocation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("invalidates a previously issued token after password reset increments the version", async () => {
    mocks.findUnique.mockResolvedValue({ active: true, role: "MEMBER", sessionVersion: 2 });
    const token = { sub: "user-1", role: "MEMBER" as const, sessionVersion: 1 };
    const refreshed = await refreshSessionToken(token);
    expect(refreshed.sub).toBeUndefined();
    expect(refreshed.role).toBeUndefined();
    expect(refreshed.sessionVersion).toBeUndefined();
  });

  it("invalidates a token when the account is disabled", async () => {
    mocks.findUnique.mockResolvedValue({ active: false, role: "MEMBER", sessionVersion: 0 });
    const refreshed = await refreshSessionToken({
      sub: "user-1", role: "MEMBER", sessionVersion: 0,
    });
    expect(refreshed.sub).toBeUndefined();
  });

  it("synchronizes role changes from the database into the current token", async () => {
    mocks.findUnique.mockResolvedValue({ active: true, role: "TREASURER", sessionVersion: 0 });
    const refreshed = await refreshSessionToken({
      sub: "user-1", role: "MEMBER", sessionVersion: 0,
    });
    expect(refreshed.sub).toBe("user-1");
    expect(refreshed.role).toBe("TREASURER");
  });

  it("rejects legacy tokens without a session version", async () => {
    const refreshed = await refreshSessionToken({ sub: "user-1", role: "MEMBER" });
    expect(refreshed.sub).toBeUndefined();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
