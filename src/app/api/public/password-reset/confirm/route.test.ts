import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn(), update: vi.fn(),
  transaction: vi.fn(), hash: vi.fn(), tokenHash: vi.fn(),
}));
vi.mock("bcryptjs", () => ({ hash: mocks.hash }));
vi.mock("@/lib/prisma", () => ({ prisma: { passwordResetToken: { findUnique: mocks.findUnique, deleteMany: mocks.deleteMany }, $transaction: mocks.transaction } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit }));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));
vi.mock("@/lib/resend", () => ({ hashVerificationToken: mocks.tokenHash }));
import { POST } from "./route";
const request = (body: unknown) => new Request("https://soaty.test/api/public/password-reset/confirm", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
describe("password reset confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.tokenHash.mockReturnValue("hashed-token");
    mocks.hash.mockResolvedValue("new-password-hash");
    mocks.findUnique.mockResolvedValue({ id: "token-1", userId: "user-1", expiresAt: new Date(Date.now() + 60_000) });
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    mocks.update.mockResolvedValue({ id: "user-1" });
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      passwordResetToken: { deleteMany: mocks.deleteMany }, user: { update: mocks.update },
    }));
  });
  it("consumes the token once and updates the password hash transactionally", async () => {
    const response = await POST(request({ token: "abcdefghijklmnopqrstuvwxyz123456", password: "a-new-very-secure-password" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "PASSWORD_RESET_COMPLETE" });
    expect(mocks.deleteMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: "token-1", userId: "user-1", expiresAt: { gt: expect.any(Date) } },
    }));
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { passwordHash: "new-password-hash", sessionVersion: { increment: 1 } } });
    expect(mocks.deleteMany).toHaveBeenNthCalledWith(2, { where: { userId: "user-1" } });
  });
  it("rejects expired links", async () => {
    mocks.findUnique.mockResolvedValue({ id: "token-1", userId: "user-1", expiresAt: new Date(Date.now() - 1) });
    const response = await POST(request({ token: "abcdefghijklmnopqrstuvwxyz123456", password: "a-new-very-secure-password" }));
    expect(response.status).toBe(410);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("rejects a token already consumed by a concurrent request", async () => {
    mocks.deleteMany.mockResolvedValueOnce({ count: 0 });
    const response = await POST(request({ token: "abcdefghijklmnopqrstuvwxyz123456", password: "a-new-very-secure-password" }));
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("rejects short passwords before accessing the token", async () => {
    const response = await POST(request({ token: "abcdefghijklmnopqrstuvwxyz123456", password: "short" }));
    expect(response.status).toBe(400);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
