import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

const { actorId } = vi.hoisted(() => ({ actorId: "treasury-integrity-integration-actor" }));

vi.mock("@/lib/authorization", async () => {
  const actual = await vi.importActual<typeof import("@/lib/authorization")>("@/lib/authorization");
  return { ...actual, requirePermission: vi.fn(async () => ({ id: actorId })) };
});

import { GET } from "./route";

const integrationSuite = process.env.DATABASE_URL ? describe : describe.skip;

integrationSuite("treasury ledger integrity PostgreSQL integration", () => {
  const suffix = randomUUID();
  const accountId = "integrity-" + suffix;
  let accountCreated = false;
  let userCreated = false;

  afterAll(async () => {
    if (accountCreated) await prisma.treasuryAccount.deleteMany({ where: { id: accountId } });
    if (userCreated) await prisma.user.deleteMany({ where: { id: actorId } });
    await prisma.$disconnect();
  });

  it("returns a complete read-only integrity report without creating financial entries", async () => {
    await prisma.user.create({
      data: {
        id: actorId,
        email: "treasury-integrity-" + suffix + "@example.test",
        name: "Treasury Integrity Integration",
        passwordHash: "integration-test-not-a-real-password",
        role: "TREASURER",
      },
    });
    userCreated = true;

    await prisma.treasuryAccount.create({
      data: {
        id: accountId,
        name: "Integrity test " + suffix,
        type: "CASH",
        currency: "HTG",
        openingBalanceMinor: 25_000n,
        createdById: actorId,
      },
    });
    accountCreated = true;

    const before = await Promise.all([
      prisma.treasuryAdjustment.count({ where: { accountId } }),
      prisma.treasuryTransfer.count({ where: { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }] } }),
      prisma.treasuryDonationAllocation.count({ where: { accountId } }),
      prisma.treasuryExpensePayment.count({ where: { accountId } }),
      prisma.auditLog.count({ where: { actorId, entityType: "TreasuryIntegrityReport" } }),
    ]);

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.readOnly).toBe(true);
    expect(payload.truncated).toBe(false);
    expect(payload.complete).toBe(true);
    expect(payload.summary.healthy).toBe(true);
    expect(payload.scanned.accounts).toBeGreaterThanOrEqual(1);
    expect(payload.findings).toBeInstanceOf(Array);

    const after = await Promise.all([
      prisma.treasuryAdjustment.count({ where: { accountId } }),
      prisma.treasuryTransfer.count({ where: { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }] } }),
      prisma.treasuryDonationAllocation.count({ where: { accountId } }),
      prisma.treasuryExpensePayment.count({ where: { accountId } }),
      prisma.auditLog.count({ where: { actorId, entityType: "TreasuryIntegrityReport" } }),
    ]);
    expect(after).toEqual(before);
  });
});
