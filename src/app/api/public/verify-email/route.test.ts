import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(), deleteToken: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn(),
  transaction: vi.fn(), hash: vi.fn(), rateLimit: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailVerificationToken: { findUnique: mocks.findUnique, delete: mocks.deleteToken },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/resend", () => ({ hashVerificationToken: mocks.hash }));
vi.mock("@/lib/read-limited-body", () => ({
  readLimitedBody: async (request: Request) => request.text(),
}));

import { GET, POST } from "./route";

function post(body: unknown) {
  return new Request("https://soaty.test/api/public/verify-email", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("public email verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hash.mockReturnValue("hashed-token");
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        user: { updateMany: mocks.updateMany },
        emailVerificationToken: { deleteMany: mocks.deleteMany },
      }),
    );
  });

  it("redirects GET links without consuming tokens, preserving locale", async () => {
    const response = await GET(new Request("https://soaty.test/api/public/verify-email?token=abcdefghijklmnopqrstuvwxyz123456&lang=ht"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://soaty.test/verifier-email?token=abcdefghijklmnopqrstuvwxyz123456&lang=ht");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("verifies a MEMBER only after explicit POST confirmation", async () => {
    mocks.findUnique.mockResolvedValue({ id: "token-1", userId: "member-1", expiresAt: new Date(Date.now() + 60_000) });
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    const response = await POST(post({ token: "abcdefghijklmnopqrstuvwxyz123456" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "EMAIL_VERIFIED" });
    expect(mocks.rateLimit).toHaveBeenCalledWith(expect.any(Request), "public-email-verification", 5, 3_600_000);
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: "hashed-token" }, select: { id: true, userId: true, expiresAt: true },
    });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "member-1", role: "MEMBER", emailVerifiedAt: null },
    }));
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { userId: "member-1" } });
  });

  it("rate limits repeated confirmation attempts before database access", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 90 });
    const response = await POST(post({ token: "abcdefghijklmnopqrstuvwxyz123456" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("90");
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects expired tokens and deletes them", async () => {
    mocks.findUnique.mockResolvedValue({ id: "token-1", userId: "member-1", expiresAt: new Date(Date.now() - 1) });
    const response = await POST(post({ token: "abcdefghijklmnopqrstuvwxyz123456" }));
    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({ error: "TOKEN_EXPIRED" });
    expect(mocks.deleteToken).toHaveBeenCalledWith({ where: { id: "token-1" } });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects malformed tokens", async () => {
    const response = await POST(post({ token: "short" }));
    expect(response.status).toBe(400);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
