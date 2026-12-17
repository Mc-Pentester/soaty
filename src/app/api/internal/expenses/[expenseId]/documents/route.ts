import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { ExpenseApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { putPrivateDocument, safeDocumentName, validateExpenseDocument } from "@/lib/private-document-storage";
import { readLimitedBytes } from "@/lib/read-limited-bytes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 128 * 1024;

export async function POST(request: Request, context: { params: Promise<{ expenseId: string }> }) {
  let storedKey: string | null = null;
  try {
    const actor = await requirePermission("expenses:create");
    const { expenseId } = await context.params;
    const expense = await prisma.expense.findUnique({ where: { id: expenseId }, select: { id: true, approval: { select: { status: true, submittedById: true } } } });
    if (!expense) return NextResponse.json({ error: "EXPENSE_NOT_FOUND" }, { status: 404 });
    if (!(expense.approval?.status === ExpenseApprovalStatus.PENDING || expense.approval?.status === ExpenseApprovalStatus.CHANGES_REQUESTED)) return NextResponse.json({ error: "EXPENSE_APPROVAL_LOCKED" }, { status: 409 });
    if (expense.approval?.status === ExpenseApprovalStatus.CHANGES_REQUESTED && expense.approval.submittedById !== actor.id) return NextResponse.json({ error: "EXPENSE_OWNER_REQUIRED" }, { status: 403 });

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
      return NextResponse.json({ error: "MULTIPART_REQUIRED" }, { status: 415 });
    }
    const body = await readLimitedBytes(request, MAX_REQUEST_BYTES);
    if (!body) return NextResponse.json({ error: "UPLOAD_TOO_LARGE" }, { status: 413 });
    const form = await new Request(request.url, { method: "POST", headers: { "Content-Type": contentType }, body: Buffer.from(body) }).formData();
    const candidate = form.get("file");
    if (!(candidate instanceof File)) return NextResponse.json({ error: "FILE_REQUIRED" }, { status: 400 });
    if (candidate.size < 8 || candidate.size > MAX_FILE_BYTES) return NextResponse.json({ error: "FILE_SIZE_INVALID" }, { status: 413 });
    const bytes = new Uint8Array(await candidate.arrayBuffer());
    if (!validateExpenseDocument(bytes, candidate.type)) {
      return NextResponse.json({ error: "UNSUPPORTED_OR_INVALID_FILE" }, { status: 415 });
    }

    const storageKey = "expense-documents/" + expenseId + "/" + randomUUID();
    const digest = createHash("sha256").update(bytes).digest("hex");
    const originalName = safeDocumentName(candidate.name);
    await putPrivateDocument(storageKey, bytes, candidate.type);
    storedKey = storageKey;

    const document = await prisma.$transaction(async (tx) => {
      const currentApproval = await tx.expenseApproval.findUnique({ where: { expenseId }, select: { status: true, submittedById: true } });
      if (!(currentApproval?.status === ExpenseApprovalStatus.PENDING || currentApproval?.status === ExpenseApprovalStatus.CHANGES_REQUESTED)) throw new Error("EXPENSE_APPROVAL_LOCKED");
      if (currentApproval.status === ExpenseApprovalStatus.CHANGES_REQUESTED && currentApproval.submittedById !== actor.id) throw new Error("EXPENSE_OWNER_REQUIRED");
      const created = await tx.expenseDocument.create({
        data: {
          expenseId, storageKey, originalName, mimeType: candidate.type,
          sizeBytes: bytes.byteLength, sha256: digest, uploadedById: actor.id,
        },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "ExpenseDocument", entityId: created.id,
          expenseId, actorId: actor.id, reason: "Ajout d’un justificatif financier",
          after: { documentId: created.id, mimeType: created.mimeType, sizeBytes: created.sizeBytes, sha256: digest },
        },
      });
      return created;
    });
    storedKey = null;
    return NextResponse.json({ document: { ...document, createdAt: document.createdAt.toISOString() } }, {
      status: 201, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    if (storedKey) {
      const { deletePrivateDocument } = await import("@/lib/private-document-storage");
      await deletePrivateDocument(storedKey).catch(() => undefined);
    }
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    if (error instanceof Error && error.message === "DOCUMENT_STORAGE_NOT_CONFIGURED") return NextResponse.json({ error: "DOCUMENT_STORAGE_NOT_CONFIGURED" }, { status: 503 });
    if (error instanceof Error && error.message === "DOCUMENT_STORAGE_CONFIGURATION_INVALID") return NextResponse.json({ error: "DOCUMENT_STORAGE_CONFIGURATION_INVALID" }, { status: 503 });
    if (error instanceof Error && error.message === "EXPENSE_APPROVAL_LOCKED") return NextResponse.json({ error: "EXPENSE_APPROVAL_LOCKED" }, { status: 409 });
    if (error instanceof Error && error.message === "EXPENSE_OWNER_REQUIRED") return NextResponse.json({ error: "EXPENSE_OWNER_REQUIRED" }, { status: 403 });
    return NextResponse.json({ error: "DOCUMENT_UPLOAD_FAILED" }, { status: 500 });
  }
}
