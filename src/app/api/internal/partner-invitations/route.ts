import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/authorization";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePartnerInvitationManager } from "@/lib/partner-access";
import { hashVerificationToken, sendPartnerInvitationEmail } from "@/lib/resend";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z.object({ email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()) }).strict();

export async function GET() {
  try {
    await requirePartnerInvitationManager();
    const invitations = await prisma.partnerInvitation.findMany({
      orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, email: true, expiresAt: true, acceptedAt: true, revokedAt: true, createdAt: true, invitedBy: { select: { name: true } } },
    });
    return NextResponse.json({ invitations }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "INVITATION_LIST_FAILED" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let invitationId: string | null = null;
  try {
    const actor = await requirePartnerInvitationManager();
    const limit = await enforceRateLimit(request, "partner-invitation-create", 10, 60 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    const body = await readLimitedBody(request, 4096);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) return NextResponse.json({ error: "ACCOUNT_ALREADY_EXISTS" }, { status: 409 });
    const activeInvitation = await prisma.partnerInvitation.findFirst({ where: { email: input.email, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } } });
    if (activeInvitation) return NextResponse.json({ error: "INVITATION_ALREADY_ACTIVE" }, { status: 409 });
    const token = randomBytes(32).toString("base64url");
    const invitation = await prisma.$transaction(async (tx) => {
      const created = await tx.partnerInvitation.create({ data: { email: input.email, tokenHash: hashVerificationToken(token), invitedById: actor.id, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
      await tx.auditLog.create({ data: { action: "CREATE", entityType: "PartnerInvitation", entityId: created.id, actorId: actor.id, after: { email: input.email, expiresAt: created.expiresAt.toISOString() } } });
      return created;
    });
    invitationId = invitation.id;
    await sendPartnerInvitationEmail(input.email, token);
    return NextResponse.json({ invitation: { id: invitation.id, email: invitation.email, expiresAt: invitation.expiresAt } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (invitationId) {
      await prisma.auditLog.deleteMany({ where: { entityType: "PartnerInvitation", entityId: invitationId } }).catch(() => undefined);
      await prisma.partnerInvitation.delete({ where: { id: invitationId } }).catch(() => undefined);
    }
    if (error instanceof z.ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
    if (error instanceof Error && error.message === "RESEND_NOT_CONFIGURED") return NextResponse.json({ error: "EMAIL_SERVICE_UNAVAILABLE" }, { status: 503 });
    if (error instanceof Error && error.message === "RESEND_DELIVERY_FAILED") return NextResponse.json({ error: "INVITATION_EMAIL_FAILED" }, { status: 503 });
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    if (error instanceof Error && error.message.includes("RATE_LIMIT")) return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
    return NextResponse.json({ error: "INVITATION_CREATE_FAILED" }, { status: 500 });
  }
}
