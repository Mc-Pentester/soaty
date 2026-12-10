import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: mocks.queryRaw } }));
import { enforceRateLimit } from "./rate-limit";

describe("trusted edge rate-limit buckets", () => {
  it("keeps the same client bucket when only forged X-Forwarded-For changes", async () => {
    process.env.RATE_LIMIT_HASH_SECRET = "r".repeat(40);
    mocks.queryRaw.mockResolvedValue([{ count: 1, resetAt: new Date(Date.now() + 60_000) }]);
    const first = new Request("https://soaty.test", { headers: {
      "cf-connecting-ip": "203.0.113.15", "x-forwarded-for": "198.51.100.1",
    }});
    const second = new Request("https://soaty.test", { headers: {
      "cf-connecting-ip": "203.0.113.15", "x-forwarded-for": "198.51.100.200",
    }});
    await enforceRateLimit(first, "donation-intent", 5, 900_000);
    await enforceRateLimit(second, "donation-intent", 5, 900_000);
    const expected = createHmac("sha256", process.env.RATE_LIMIT_HASH_SECRET!)
      .update("donation-intent:203.0.113.15").digest("hex");
    expect(mocks.queryRaw.mock.calls[0][1]).toBe(expected);
    expect(mocks.queryRaw.mock.calls[1][1]).toBe(expected);
  });
});
