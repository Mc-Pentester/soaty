import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  compare: vi.fn(),
  rateLimitByIdentifier: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimitByIdentifier: mocks.rateLimitByIdentifier,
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

const request = {
  headers: { "cf-connecting-ip": "203.0.113.10" },
};

describe("SOATY credentials authentication and email verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue(user());
    mocks.compare.mockResolvedValue(true);
    mocks.rateLimitByIdentifier.mockResolvedValue({ allowed: true, retryAfterSeconds: 900 });
  });

  it("rejects a MEMBER account until its email is verified", async () => {
    mocks.findUnique.mockResolvedValue(user({ emailVerifiedAt: null }));
    await expect(authorizeCredentials({
      email: "MEMBER@example.test",
      password: "valid-password",
    }, request)).rejects.toThrow("EMAIL_NOT_VERIFIED");
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "member@example.test" },
    }));
  });

  it("allows a MEMBER account after email verification", async () => {
    const result = await authorizeCredentials({
      email: "MEMBER@example.test",
      password: "valid-password",
    }, request);
    expect(result).toMatchObject({
      id: "user-1", email: "member@example.test", name: "SOATY Member", role: "MEMBER",
    });
    expect(mocks.rateLimitByIdentifier).toHaveBeenCalledWith(
      "login-ip", "203.0.113.10", 30, 15 * 60 * 1000,
    );
    expect(mocks.rateLimitByIdentifier).toHaveBeenCalledWith(
      "login-email", "member@example.test", 8, 15 * 60 * 1000,
    );
  });

  it("does not require email verification for provisioned staff accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ role: "ADMIN", emailVerifiedAt: null }));
    const result = await authorizeCredentials({
      email: "STAFF@example.test",
      password: "valid-password",
    }, request);
    expect(result).toMatchObject({ id: "user-1", role: "ADMIN" });
  });

  it("rejects inactive accounts", async () => {
    mocks.findUnique.mockResolvedValue(user({ active: false }));
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "valid-password",
    }, request)).resolves.toBeNull();
    expect(mocks.compare).not.toHaveBeenCalled();
  });

  it("rejects an incorrect password", async () => {
    mocks.compare.mockResolvedValue(false);
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "incorrect-password",
    }, request)).resolves.toBeNull();
  });

  it("rejects an unknown email without comparing a password", async () => {
    mocks.findUnique.mockResolvedValue(null);
    await expect(authorizeCredentials({
      email: "unknown@example.test",
      password: "valid-password",
    }, request)).resolves.toBeNull();
    expect(mocks.compare).not.toHaveBeenCalled();
  });

  it("stops login attempts when the source IP bucket is exhausted", async () => {
    mocks.rateLimitByIdentifier.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 300 });
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "valid-password",
    }, request)).resolves.toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.compare).not.toHaveBeenCalled();
    expect(mocks.rateLimitByIdentifier).toHaveBeenCalledTimes(1);
  });

  it("stops login attempts when the mailbox bucket is exhausted", async () => {
    mocks.rateLimitByIdentifier
      .mockResolvedValueOnce({ allowed: true, retryAfterSeconds: 900 })
      .mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 300 });
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "valid-password",
    }, request)).resolves.toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.compare).not.toHaveBeenCalled();
  });

  it("fails closed when the trusted client IP is unavailable", async () => {
    await expect(authorizeCredentials({
      email: "member@example.test",
      password: "valid-password",
    }, { headers: {} })).rejects.toThrow("LOGIN_RATE_LIMIT_UNAVAILABLE");
    expect(mocks.findUnique).not.toHaveBeenCalled();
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
