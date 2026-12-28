import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePartnerDocumentManager } from "@/lib/partner-access";
import { AuthorizationError } from "@/lib/authorization";

const schema = z.object({ published: z.boolean().optional(), archived: z.boolean().optional() }).strict()
  .refine((v) => v.published !== undefined || v.archived !== undefined, "NO_CHANGES");

export async function PATCH(request: Request, context: { params: Promise<{ documentId: string }> }) {
  try {
    const actor = await requirePartnerDocumentManager();
    const { documentId } = await context.params;
    const input = schema.parse(await request.json());
    const before = await prisma.partnerDocument.findUnique({ where: { id: documentId } });
    if (!before) return NextResponse.json({ error: "DOCUMENT_NOT_FOUND" }, { status: 404 });
    const updated = await prisma.$transaction(async (tx) => {
      const document = await tx.partnerDocument.update({ where: { id: documentId }, data: {
        ...(input.published !== undefined ? { publishedAt: input.published ? (before.publishedAt ?? new Date()) : null } : {}),
        ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
      } });
      await tx.auditLog.create({ data: { action: "UPDATE", entityType: "PartnerDocument", entityId: documentId, actorId: actor.id,
        before: { publishedAt: before.publishedAt?.toISOString() ?? null, archivedAt: before.archivedAt?.toISOString() ?? null },
        after: { publishedAt: document.publishedAt?.toISOString() ?? null, archivedAt: document.archivedAt?.toISOString() ?? null } } });
      return document;
    });
    return NextResponse.json({ document: { id: updated.id, publishedAt: updated.publishedAt, archivedAt: updated.archivedAt } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "DOCUMENT_UPDATE_FAILED" }, { status: 500 });
  }
}
