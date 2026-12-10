import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

const { actorId } = vi.hoisted(() => ({ actorId: "treasury-race-integration-actor" }));

vi.mock("@/lib/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/lib/authorization")>("@/lib/authorization");
  return {
    ...actual,
    requirePermission: vi.fn(async () => ({ id: actorId })),
  };
});

import { POST } from "./route";

const integrationSuite = process.env.DATABASE_URL ? describe : describe.skip;

integrationSuite("treasury adjustment PostgreSQL integration", () => {
  const suffix = randomUUID();
  const userId = actorId;
  const accountId = "treasury-race-" + suffix;
  let accountCreated = false;
  let userCreated = false;

  afterAll(async () => {
    if (accountCreated) {
      await prisma.auditLog.deleteMany({ where: { entityType: "TreasuryAdjustment", entityId: { startsWith: "" } } });
      await prisma.treasuryAdjustment.deleteMany({ where: { accountId } });
      await prisma.treasuryAccount.deleteMany({ where: { id: accountId } });
    }
    if (userCreated) await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("prevents concurrent withdrawals from spending the same treasury balance twice", async () => {
    await prisma.user.create({
      data: {
        id: userId,
        email: "treasury-race-" + suffix + "@example.test",
        name: "Treasury Integration",
        passwordHash: "integration-test-not-a-real-password",
        role: "TREASURER",
      },
    });
    userCreated = true;

    await prisma.treasuryAccount.create({
      data: {
        id: accountId,
        name: "Race test " + suffix,
        type: "CASH",
        currency: "HTG",
        openingBalanceMinor: 10_000n,
        createdById: userId,
      },
    });
    accountCreated = true;

    const makeRequest = () => POST(
      new Request("https://soaty.test/api/internal/treasury/accounts/" + accountId + "/adjustments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          direction: "DECREASE",
          amount: "80.00",
          occurredAt: new Date().toISOString(),
          reason: "Concurrent withdrawal integration test",
        }),
      }),
      { params: Promise.resolve({ accountId }) },
    );

    const responses = await Promise.all([makeRequest(), makeRequest()]);
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409]);

    const [adjustmentCount, adjustments, auditCount] = await Promise.all([
      prisma.treasuryAdjustment.count({ where: { accountId } }),
      prisma.treasuryAdjustment.aggregate({
        where: { accountId },
        _sum: { amountMinor: true },
      }),
      prisma.auditLog.count({
        where: { entityType: "TreasuryAdjustment", reason: "Concurrent withdrawal integration test" },
      }),
    ]);

    expect(adjustmentCount).toBe(1);
    expect(adjustments._sum.amountMinor).toBe(8_000n);
    expect(auditCount).toBe(1);
    expect(10_000n - (adjustments._sum.amountMinor ?? 0n)).toBe(2_000n);
  });
});
