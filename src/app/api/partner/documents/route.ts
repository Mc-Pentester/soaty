import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { PartnerDocumentCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePartnerDocumentManager, requirePartnerSpaceAccess } from "@/lib/partner-access";
import { putPrivateDocument, safeDocumentName, validateExpenseDocument, deletePrivateDocument } from "@/lib/private-document-storage";
import { readLimitedBytes } from "@/lib/read-limited-bytes";
import { AuthorizationError } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const metadataSchema = z.object({ title: z.string().trim().min(2).max(180), description: z.string().trim().max(2000).optional().nullable(), category: z.nativeEnum(PartnerDocumentCategory), projectName: z.string().trim().max(180).optional().nullable(), published: z.enum(["true","false"]).default("false") }).strict().superRefine((value, context) => { if (value.category === PartnerDocumentCategory.PROJECT && !value.projectName) context.addIssue({ code: z.ZodIssueCode.custom, path: ["projectName"], message: "PROJECT_NAME_REQUIRED" }); });

export async function GET() {
  try {
    const actor = await requirePartnerSpaceAccess();
    const isPartner = actor.role === "PARTNER";
    const documents = await prisma.partnerDocument.findMany({
      where: isPartner ? { publishedAt: { not: null }, archivedAt: null } : { archivedAt: null },
      orderBy: [{ category: "asc" }, { createdAt: "desc" }],
      select: { id: true, title: true, description: true, category: true, projectName: true, originalName: true, mimeType: true, sizeBytes: true, publishedAt: true, createdAt: true },
    });
    return NextResponse.json({ documents }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    return NextResponse.json({ error: "DOCUMENT_LIST_FAILED" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let storageKey: string | null = null;
  try {
    const actor = await requirePartnerDocumentManager();
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) return NextResponse.json({ error: "MULTIPART_REQUIRED" }, { status: 415 });
    const body = await readLimitedBytes(request, MAX_FILE_BYTES + 64 * 1024);
    if (!body) return NextResponse.json({ error: "UPLOAD_TOO_LARGE" }, { status: 413 });
    const form = await new Request(request.url, { method: "POST", headers: { "Content-Type": contentType }, body: Buffer.from(body) }).formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 8 || file.size > MAX_FILE_BYTES) return NextResponse.json({ error: "FILE_SIZE_INVALID" }, { status: 413 });
    const metadata = metadataSchema.parse({ title: form.get("title"), description: form.get("description") || null, category: form.get("category"), projectName: form.get("projectName") || null, published: form.get("published") ?? "false" });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validateExpenseDocument(bytes, file.type)) return NextResponse.json({ error: "UNSUPPORTED_OR_INVALID_FILE" }, { status: 415 });
    storageKey = "partner-documents/" + randomUUID();
    const digest = createHash("sha256").update(bytes).digest("hex");
    await putPrivateDocument(storageKey, bytes, file.type);
    const created = await prisma.$transaction(async (tx) => {
      const document = await tx.partnerDocument.create({ data: { title: metadata.title, description: metadata.description || null, category: metadata.category, projectName: metadata.projectName || null, storageKey: storageKey!, originalName: safeDocumentName(file.name), mimeType: file.type, sizeBytes: bytes.byteLength, sha256: digest, uploadedById: actor.id, publishedAt: metadata.published === "true" ? new Date() : null } });
      await tx.auditLog.create({ data: { action: "CREATE", entityType: "PartnerDocument", entityId: document.id, actorId: actor.id, after: { title: document.title, category: document.category, published: Boolean(document.publishedAt), sha256: digest } } });
      return document;
    });
    storageKey = null;
    return NextResponse.json({ document: { id: created.id, title: created.title, category: created.category, publishedAt: created.publishedAt } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (storageKey) await deletePrivateDocument(storageKey).catch(() => undefined);
    if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    if (error instanceof Error && error.message.startsWith("DOCUMENT_STORAGE_")) return NextResponse.json({ error: error.message }, { status: 503 });
    return NextResponse.json({ error: "DOCUMENT_UPLOAD_FAILED" }, { status: 500 });
  }
}
