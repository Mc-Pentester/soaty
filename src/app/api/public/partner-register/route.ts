import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashVerificationToken } from "@/lib/resend";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";

export const runtime = "nodejs";
const schema = z.object({ token: z.string().min(32).max(128), name: z.string().trim().min(2).max(120), password: z.string().min(14).max(128) }).strict();

export async function POST(request: Request) {
  try {
    const limit = await enforceRateLimit(request, "partner-registration", 5, 60 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    const body = await readLimitedBody(request, 8192);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    const passwordHash = await hash(input.password, 12);
    const now = new Date();
    const user = await prisma.$transaction(async (tx) => {
      const invitation = await tx.partnerInvitation.findUnique({ where: { tokenHash: hashVerificationToken(input.token) } });
      if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= now) throw new Error("INVITATION_INVALID");
      const created = await tx.user.create({ data: { email: invitation.email, name: input.name, passwordHash, role: "PARTNER", active: true, emailVerifiedAt: now }, select: { id: true, email: true, name: true, role: true } });
      const claimed = await tx.partnerInvitation.updateMany({ where: { id: invitation.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { acceptedAt: now, acceptedById: created.id } });
      if (claimed.count !== 1) throw new Error("INVITATION_INVALID");
      await tx.auditLog.create({ data: { action: "CREATE", entityType: "User", entityId: created.id, actorId: created.id, after: { email: created.email, role: created.role, source: "partner_invitation" } } });
      await tx.auditLog.create({ data: { action: "VALIDATE", entityType: "PartnerInvitation", entityId: invitation.id, actorId: created.id, after: { acceptedById: created.id, acceptedAt: now.toISOString() } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ user, redirectTo: "/espace-partenaire" }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
    if (error instanceof Error && error.message === "INVITATION_INVALID") return NextResponse.json({ error: "INVITATION_INVALID_OR_EXPIRED" }, { status: 400 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "ACCOUNT_ALREADY_EXISTS" }, { status: 409 });
    return NextResponse.json({ error: "PARTNER_REGISTRATION_FAILED" }, { status: 500 });
  }
}
