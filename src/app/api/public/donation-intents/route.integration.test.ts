import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { POST } from "./route";

const integrationSuite = process.env.DATABASE_URL ? describe : describe.skip;

integrationSuite("public donation intent PostgreSQL integration", () => {
  const marker = randomUUID();
  const reference = `SOATY-INT-INTEGRATION-${marker.replaceAll("-", "").toUpperCase()}`;
  let createdId: string | undefined;

  afterAll(async () => {
    if (createdId) {
      await prisma.auditLog.deleteMany({
        where: { entityType: "DonationIntent", entityId: createdId },
      });
      await prisma.donationIntent.deleteMany({ where: { id: createdId } });
    }
    await prisma.$disconnect();
  });

  it("persists the public intention and its audit entry in one database transaction", async () => {
    const response = await POST(new Request("https://soaty.test/api/public/donation-intents", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "198.51.100.42",
      },
      body: JSON.stringify({
        name: "SOATY Integration Donor",
        email: `integration-${marker}@example.test`,
        phone: "",
        amount: "125.00",
        currency: "HTG",
        campaignId: "",
        message: "PostgreSQL integration test",
        website: "",
      }),
    }));

    expect(response.status).toBe(201);
    const payload = await response.json() as { accepted: boolean; reference: string };
    expect(payload.accepted).toBe(true);
    expect(payload.reference).toMatch(/^SOATY-INT-/);

    const persisted = await prisma.donationIntent.findUnique({
      where: { reference: payload.reference },
    });
    expect(persisted).not.toBeNull();
    expect(persisted).toMatchObject({
      name: "SOATY Integration Donor",
      email: `integration-${marker}@example.test`,
      amountMinor: 12500n,
      currency: "HTG",
      status: "OPEN",
    });
    createdId = persisted!.id;

    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "DonationIntent",
        entityId: persisted!.id,
        action: "CREATE",
      },
    });
    expect(audit).not.toBeNull();
    expect(audit?.after).toMatchObject({
      amountMinor: "12500",
      currency: "HTG",
      campaignId: null,
      status: "OPEN",
    });
  });
});
