import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePartnerSpaceAccess } from "@/lib/partner-access";
import { AuthorizationError } from "@/lib/authorization";
import { getPrivateDocument } from "@/lib/private-document-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function disposition(name: string, mode: string) {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
  return (mode === "inline" ? "inline" : "attachment") + "; filename=\"" + safe + "\"; filename*=UTF-8''" + encodeURIComponent(name);
}

export async function GET(request: Request, context: { params: Promise<{ documentId: string }> }) {
  try {
    const actor = await requirePartnerSpaceAccess();
    const { documentId } = await context.params;
    const document = await prisma.partnerDocument.findUnique({ where: { id: documentId }, select: { storageKey: true, originalName: true, mimeType: true, sizeBytes: true, sha256: true, publishedAt: true, archivedAt: true } });
    if (!document || document.archivedAt || (actor.role === "PARTNER" && !document.publishedAt)) return NextResponse.json({ error: "DOCUMENT_NOT_FOUND" }, { status: 404 });
    const bytes = await getPrivateDocument(document.storageKey);
    if (bytes.byteLength !== document.sizeBytes || createHash("sha256").update(bytes).digest("hex") !== document.sha256) return NextResponse.json({ error: "DOCUMENT_INTEGRITY_ERROR" }, { status: 500 });
    const mode = new URL(request.url).searchParams.get("mode") === "inline" ? "inline" : "download";
    const safeInlineType = ["application/pdf", "image/jpeg", "image/png"].includes(document.mimeType) ? document.mimeType : "application/octet-stream";
    return new NextResponse(Buffer.from(bytes), { headers: {
      "Content-Type": safeInlineType, "Content-Length": String(bytes.byteLength), "Content-Disposition": disposition(document.originalName, mode),
      "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'", "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    if (error instanceof Error && error.message === "DOCUMENT_NOT_FOUND") return NextResponse.json({ error: "DOCUMENT_NOT_FOUND" }, { status: 404 });
    if (error instanceof Error && error.message.startsWith("DOCUMENT_STORAGE_")) return NextResponse.json({ error: error.message }, { status: 503 });
    return NextResponse.json({ error: "DOCUMENT_ACCESS_FAILED" }, { status: 500 });
  }
}
