import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: mocks.queryRaw } }));

import { enforceRateLimit } from "./rate-limit";

describe("rate limit client identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RATE_LIMIT_HASH_SECRET = "r".repeat(40);
    mocks.queryRaw.mockResolvedValue([{ count: 1, resetAt: new Date(Date.now() + 60_000) }]);
  });

  it("uses only the trusted edge IP and ignores spoofable forwarding headers", async () => {
    const request = new Request("https://soaty.test", { headers: {
      "cf-connecting-ip": "203.0.113.10",
      "x-forwarded-for": "198.51.100.99",
      "x-real-ip": "192.0.2.77",
    }});
    await enforceRateLimit(request, "checkout", 3, 60_000);
    const expected = createHmac("sha256", process.env.RATE_LIMIT_HASH_SECRET!)
      .update("checkout:203.0.113.10").digest("hex");
    expect(mocks.queryRaw.mock.calls[0][1]).toBe(expected);
  });

  it("fails closed when the trusted edge IP is missing or invalid", async () => {
    await expect(enforceRateLimit(new Request("https://soaty.test", {
      headers: { "x-forwarded-for": "203.0.113.10", "x-real-ip": "203.0.113.10" },
    }), "checkout", 3, 60_000)).rejects.toThrow("TRUSTED_CLIENT_IP_UNAVAILABLE");
    await expect(enforceRateLimit(new Request("https://soaty.test", {
      headers: { "cf-connecting-ip": "not-an-ip" },
    }), "checkout", 3, 60_000)).rejects.toThrow("TRUSTED_CLIENT_IP_UNAVAILABLE");
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });
});
