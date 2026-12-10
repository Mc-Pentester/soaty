import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), rateLimitByIdentifier: vi.fn(), findUnique: vi.fn(), issueToken: vi.fn(), sendEmail: vi.fn(),
  hash: vi.fn(), deleteMany: vi.fn(),
  scheduled: null as null | (() => void | Promise<void>),
  after: vi.fn((callback: () => void | Promise<void>) => { mocks.scheduled = callback; }),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: mocks.after };
});
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique }, emailVerificationToken: { deleteMany: mocks.deleteMany } },
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: mocks.rateLimit,
  enforceRateLimitByIdentifier: mocks.rateLimitByIdentifier,
}));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));
vi.mock("@/lib/resend", () => ({
  issueEmailVerificationToken: mocks.issueToken,
  sendEmailVerification: mocks.sendEmail,
  hashVerificationToken: mocks.hash,
}));

import { POST } from "./route";

function request(email = "MEMBER@example.test") {
  return new Request("https://soaty.test/api/public/verification/resend", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, lang: "fr" }),
  });
}

async function runScheduledTask() {
  if (!mocks.scheduled) throw new Error("Expected a scheduled after-response task");
  await mocks.scheduled();
}

describe("public verification email resend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.scheduled = null;
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.rateLimitByIdentifier.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.findUnique.mockResolvedValue({
      id: "member-1", name: "Jean", email: "member@example.test", role: "MEMBER", emailVerifiedAt: null,
    });
    mocks.issueToken.mockResolvedValue("new-token");
    mocks.hash.mockReturnValue("hash-of-new-token");
    mocks.sendEmail.mockResolvedValue({ id: "email-1" });
    mocks.deleteMany.mockResolvedValue({ count: 1 });
  });

  it("returns the generic response before attempting email delivery", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_NEEDS_VERIFICATION_EMAIL_SENT" });
    expect(mocks.rateLimitByIdentifier).toHaveBeenCalledWith(
      "public-verification-resend-email", "member@example.test", 2, 3_600_000,
    );
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "member@example.test" } }));
    expect(mocks.after).toHaveBeenCalledOnce();
    expect(mocks.issueToken).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    await runScheduledTask();
    expect(mocks.sendEmail).toHaveBeenCalledWith("member@example.test", "Jean", "new-token", "fr");
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it("rate limits by normalized mailbox before looking up the account", async () => {
    mocks.rateLimitByIdentifier.mockResolvedValue({ allowed: false, retryAfterSeconds: 420 });
    const response = await POST(request("Member@Example.test"));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("420");
    expect(mocks.rateLimitByIdentifier).toHaveBeenCalledWith(
      "public-verification-resend-email", "member@example.test", 2, 3_600_000,
    );
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("does not reveal whether an account exists", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_NEEDS_VERIFICATION_EMAIL_SENT" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("deletes only the token whose delivery failed", async () => {
    mocks.sendEmail.mockRejectedValue(new Error("Resend unavailable"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.deleteMany).not.toHaveBeenCalled();

    await runScheduledTask();
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { userId: "member-1", tokenHash: "hash-of-new-token" },
    });
  });

  it("stops requests at the IP bucket before reading the request body", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(mocks.rateLimitByIdentifier).not.toHaveBeenCalled();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
