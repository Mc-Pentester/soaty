import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), findUnique: vi.fn(), issueToken: vi.fn(), sendEmail: vi.fn(),
  hash: vi.fn(), deleteMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique }, emailVerificationToken: { deleteMany: mocks.deleteMany } },
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));
vi.mock("@/lib/resend", () => ({
  issueEmailVerificationToken: mocks.issueToken,
  sendEmailVerification: mocks.sendEmail,
  hashVerificationToken: mocks.hash,
}));

import { POST } from "./route";

function request() {
  return new Request("https://soaty.test/api/public/verification/resend", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "MEMBER@example.test", lang: "fr" }),
  });
}

describe("public verification email resend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.findUnique.mockResolvedValue({
      id: "member-1", name: "Jean", email: "member@example.test", role: "MEMBER", emailVerifiedAt: null,
    });
    mocks.issueToken.mockResolvedValue("new-token");
    mocks.hash.mockReturnValue("hash-of-new-token");
    mocks.sendEmail.mockResolvedValue({ id: "email-1" });
    mocks.deleteMany.mockResolvedValue({ count: 1 });
  });

  it("keeps the response generic when an email is sent", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_NEEDS_VERIFICATION_EMAIL_SENT" });
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "member@example.test" } }));
    expect(mocks.sendEmail).toHaveBeenCalledWith("member@example.test", "Jean", "new-token", "fr");
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes only the token whose delivery failed", async () => {
    mocks.sendEmail.mockRejectedValue(new Error("Resend unavailable"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { userId: "member-1", tokenHash: "hash-of-new-token" },
    });
  });

  it("does not reveal whether an account exists", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_NEEDS_VERIFICATION_EMAIL_SENT" });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
