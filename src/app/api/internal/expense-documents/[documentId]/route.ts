import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { getPrivateDocument } from "@/lib/private-document-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dispositionName(name: string) {
  const ascii = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "justificatif";
  return "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encodeURIComponent(name);
}

export async function GET(_request: Request, context: { params: Promise<{ documentId: string }> }) {
  try {
    await requirePermission("expenses:read");
    const { documentId } = await context.params;
    const document = await prisma.expenseDocument.findUnique({
      where: { id: documentId },
      select: { storageKey: true, originalName: true, mimeType: true, sizeBytes: true, sha256: true },
    });
    if (!document) return NextResponse.json({ error: "DOCUMENT_NOT_FOUND" }, { status: 404 });
    const bytes = await getPrivateDocument(document.storageKey);
    if (bytes.byteLength !== document.sizeBytes || createHash("sha256").update(bytes).digest("hex") !== document.sha256) return NextResponse.json({ error: "DOCUMENT_INTEGRITY_ERROR" }, { status: 500 });
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": dispositionName(document.originalName),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    if (error instanceof Error && ["DOCUMENT_STORAGE_NOT_CONFIGURED", "DOCUMENT_STORAGE_CONFIGURATION_INVALID"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 503 });
    if (error instanceof Error && error.message === "DOCUMENT_NOT_FOUND") return NextResponse.json({ error: "DOCUMENT_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ error: "DOCUMENT_DOWNLOAD_FAILED" }, { status: 500 });
  }
}
