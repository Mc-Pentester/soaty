import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePartnerInvitationManager } from "@/lib/partner-access";

export const runtime = "nodejs";
export async function DELETE(_request: Request, context: { params: Promise<{ invitationId: string }> }) {
  try {
    const actor = await requirePartnerInvitationManager();
    const { invitationId } = await context.params;
    const result = await prisma.$transaction(async (tx) => {
      const invitation = await tx.partnerInvitation.findUnique({ where: { id: invitationId } });
      if (!invitation) return null;
      if (invitation.acceptedAt || invitation.revokedAt) return invitation;
      const updated = await tx.partnerInvitation.update({ where: { id: invitationId }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { action: "CANCEL", entityType: "PartnerInvitation", entityId: invitationId, actorId: actor.id, before: { revokedAt: null }, after: { revokedAt: updated.revokedAt?.toISOString() } } });
      return updated;
    });
    if (!result) return NextResponse.json({ error: "INVITATION_NOT_FOUND" }, { status: 404 });
    if (result.acceptedAt) return NextResponse.json({ error: "INVITATION_ALREADY_ACCEPTED" }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    return NextResponse.json({ error: "INVITATION_REVOKE_FAILED" }, { status: 500 });
  }
}
