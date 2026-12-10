import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(),
  enforceRateLimitByIdentifier: vi.fn(),
  transaction: vi.fn(),
  hash: vi.fn(),
  issueToken: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: mocks.enforceRateLimit,
  enforceRateLimitByIdentifier: mocks.enforceRateLimitByIdentifier,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("bcryptjs", () => ({ hash: mocks.hash }));
vi.mock("@/lib/resend", () => ({
  issueEmailVerificationToken: mocks.issueToken,
  sendEmailVerification: mocks.sendEmail,
}));

import { POST } from "./route";

const request = () => new Request("https://soaty.test/api/public/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    name: "Test Member",
    email: "Member@Example.test",
    password: "a-strong-password-123",
    lang: "fr",
  }),
});

describe("public registration security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "test-key";
    process.env.RESEND_FROM_EMAIL = "noreply@example.test";
    process.env.SOATY_PUBLIC_URL = "https://soaty.test";
    mocks.enforceRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.enforceRateLimitByIdentifier.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.hash.mockResolvedValue("password-hash");
    mocks.issueToken.mockResolvedValue("verification-token");
    mocks.sendEmail.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation(async (operation: unknown) => {
      if (typeof operation === "function") {
        return operation({
          user: { create: vi.fn().mockResolvedValue({
            id: "member-1", name: "Test Member", email: "member@example.test",
            role: "MEMBER", createdAt: new Date(),
          }) },
          auditLog: { create: vi.fn().mockResolvedValue({}) },
        });
      }
      return Promise.all(operation as Promise<unknown>[]);
    });
  });

  it("rate limits registrations by normalized email as well as trusted IP", async () => {
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(mocks.enforceRateLimitByIdentifier).toHaveBeenCalledWith(
      "public-registration-email", "member@example.test", 3, 60 * 60 * 1000,
    );
  });

  it("returns the same generic response when the email already exists", async () => {
    mocks.transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed", { code: "P2002", clientVersion: "test" },
    ));
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ message: "VERIFICATION_EMAIL_SENT" });
  });

  it("stops before creating an account when the mailbox bucket is exhausted", async () => {
    mocks.enforceRateLimitByIdentifier.mockResolvedValue({ allowed: false, retryAfterSeconds: 120 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.hash).not.toHaveBeenCalled();
  });
});
