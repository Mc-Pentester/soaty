import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(), rateLimitByIdentifier: vi.fn(), findUnique: vi.fn(),
  issueToken: vi.fn(), sendEmail: vi.fn(), after: vi.fn((callback: () => void | Promise<void>) => { mocks.task = callback; }),
  task: null as null | (() => void | Promise<void>),
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: mocks.after };
});
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.rateLimit, enforceRateLimitByIdentifier: mocks.rateLimitByIdentifier }));
vi.mock("@/lib/read-limited-body", () => ({ readLimitedBody: async (request: Request) => request.text() }));
vi.mock("@/lib/resend", () => ({ issuePasswordResetToken: mocks.issueToken, sendPasswordResetEmail: mocks.sendEmail }));
import { POST } from "./route";
const request = (email = "MEMBER@example.test") => new Request("https://soaty.test/api/public/password-reset/request", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }),
});
describe("password reset request", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.task = null;
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.rateLimitByIdentifier.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
    mocks.findUnique.mockResolvedValue({ id: "u1", email: "member@example.test", name: "Jean", active: true });
    mocks.issueToken.mockResolvedValue("secure-reset-token");
    mocks.sendEmail.mockResolvedValue({ id: "mail-1" });
  });
  it("uses a generic response and sends asynchronously only for an active account", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_CAN_BE_RESET_EMAIL_SENT" });
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "member@example.test" } }));
    expect(mocks.after).toHaveBeenCalledOnce();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    await mocks.task?.();
    expect(mocks.sendEmail).toHaveBeenCalledWith("member@example.test", "Jean", "secure-reset-token", "fr");
  });
  it("does not disclose unknown or inactive accounts", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "IF_ACCOUNT_CAN_BE_RESET_EMAIL_SENT" });
    expect(mocks.after).not.toHaveBeenCalled();
  });
  it("limits repeated requests by IP and mailbox", async () => {
    mocks.rateLimitByIdentifier.mockResolvedValue({ allowed: false, retryAfterSeconds: 90 });
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("90");
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
