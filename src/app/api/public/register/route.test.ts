import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(),
  transaction: vi.fn(),
  userCreate: vi.fn(),
  auditCreate: vi.fn(),
  hash: vi.fn(),
  issueToken: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/read-limited-body", () => ({
  readLimitedBody: async (request: Request) => request.text(),
}));
vi.mock("bcryptjs", () => ({ hash: mocks.hash }));
vi.mock("@/lib/resend", () => ({ issueEmailVerificationToken: mocks.issueToken, sendEmailVerification: mocks.sendEmail }));

import { POST } from "./route";

function request(overrides: Record<string, unknown> = {}) {
  return new Request("https://soaty.test/api/public/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Jean Donor",
      email: "JEAN@example.test",
      password: "A-secure-password-123",
      ...overrides,
    }),
  });
}

describe("public member registration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "SOATY <test@example.test>");
    vi.stubEnv("SOATY_PUBLIC_URL", "https://soaty.test");
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.hash.mockResolvedValue("hashed-password");
    mocks.issueToken.mockResolvedValue("random-verification-token");
    mocks.sendEmail.mockResolvedValue({ id: "email-1" });
    mocks.userCreate.mockResolvedValue({
      id: "member-1", name: "Jean Donor", email: "jean@example.test", role: "MEMBER",
      createdAt: new Date("2026-12-10T12:00:00Z"),
    });
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({ user: { create: mocks.userCreate }, auditLog: { create: mocks.auditCreate } }),
    );
  });

  it("creates a public MEMBER account and records an audit entry", async () => {
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ message: "VERIFICATION_EMAIL_SENT" });
    expect(mocks.issueToken).toHaveBeenCalledWith("member-1");
    expect(mocks.sendEmail).toHaveBeenCalledWith("jean@example.test", "Jean Donor", "random-verification-token", "fr");
    expect(mocks.userCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        email: "jean@example.test", role: "MEMBER", active: true, passwordHash: "hashed-password",
      }),
    }));
    expect(mocks.auditCreate).toHaveBeenCalledOnce();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("does not accept a role supplied by the visitor", async () => {
    const response = await POST(request({ role: "ADMIN" }));
    expect(response.status).toBe(400);
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it("applies the public registration rate limit", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 120 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("120");
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it("rejects passwords shorter than fourteen characters", async () => {
    const response = await POST(request({ password: "too-short" }));
    expect(response.status).toBe(400);
    expect(mocks.userCreate).not.toHaveBeenCalled();
  });

  it("returns a conflict when the email is already registered", async () => {
    mocks.transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Unique constraint", {
      code: "P2002", clientVersion: "6.19.3",
    }));
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "EMAIL_ALREADY_EXISTS" });
  });
});
