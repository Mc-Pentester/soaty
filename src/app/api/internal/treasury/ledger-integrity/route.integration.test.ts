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
  const statementId = "integrity-statement-" + suffix;
  const cashCountId = "integrity-count-" + suffix;
  let accountCreated = false;
  let userCreated = false;
  let statementCreated = false;
  let cashCountCreated = false;

  afterAll(async () => {
    if (statementCreated) {
      await prisma.treasuryBankStatementLine.deleteMany({ where: { statementId } });
      await prisma.treasuryBankStatement.deleteMany({ where: { id: statementId } });
    }
    if (cashCountCreated) await prisma.treasuryCashCount.deleteMany({ where: { id: cashCountId } });
    if (accountCreated) await prisma.treasuryAccount.deleteMany({ where: { id: accountId } });
    if (userCreated) await prisma.user.deleteMany({ where: { id: actorId } });
    await prisma.$disconnect();
  });

  it("returns a complete read-only report without mutating any treasury or audit records", async () => {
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

    await prisma.treasuryCashCount.create({
      data: {
        id: cashCountId,
        accountId,
        countedAt: new Date("2026-12-10T12:00:00.000Z"),
        expectedBalanceMinor: 25_000n,
        countedBalanceMinor: 25_000n,
        differenceMinor: 0n,
        reason: "Operational integrity integration fixture",
        recordedById: actorId,
      },
    });
    cashCountCreated = true;

    await prisma.treasuryBankStatement.create({
      data: {
        id: statementId,
        accountId,
        periodStart: new Date("2026-12-01T00:00:00.000Z"),
        periodEnd: new Date("2026-12-31T23:59:59.999Z"),
        openingBalanceMinor: 25_000n,
        closingBalanceMinor: 25_500n,
        status: "OPEN",
        createdById: actorId,
        lines: {
          create: [{
            direction: "CREDIT",
            amountMinor: 500n,
            occurredAt: new Date("2026-12-10T12:00:00.000Z"),
            description: "Operational integrity integration fixture",
          }],
        },
      },
    });
    statementCreated = true;

    const snapshot = async () => Promise.all([
      prisma.treasuryAdjustment.count({ where: { accountId } }),
      prisma.treasuryTransfer.count({ where: { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }] } }),
      prisma.treasuryDonationAllocation.count({ where: { accountId } }),
      prisma.treasuryExpensePayment.count({ where: { accountId } }),
      prisma.treasuryCashCount.count({ where: { accountId } }),
      prisma.treasuryBankStatement.count({ where: { accountId } }),
      prisma.treasuryBankStatementLine.count({ where: { statementId } }),
      prisma.auditLog.count({ where: { actorId, entityType: "TreasuryIntegrityReport" } }),
    ]);

    const before = await snapshot();
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(payload.readOnly).toBe(true);
    expect(payload.truncated).toBe(false);
    expect(payload.complete).toBe(true);
    expect(payload.summary.healthy).toBe(true);
    expect(payload.scanned.accounts).toBeGreaterThanOrEqual(1);
    expect(payload.scanned.cashCounts).toBeGreaterThanOrEqual(1);
    expect(payload.scanned.bankStatements).toBeGreaterThanOrEqual(1);
    expect(payload.findings).toBeInstanceOf(Array);

    const after = await snapshot();
    expect(after).toEqual(before);
  });
});
