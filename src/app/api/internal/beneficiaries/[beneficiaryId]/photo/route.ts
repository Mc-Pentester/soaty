import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { deletePrivateDocument, getPrivateDocument, putPrivateDocument, validateBeneficiaryPhoto } from "@/lib/private-document-storage";
import { readLimitedBytes } from "@/lib/read-limited-bytes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 128 * 1024;

function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof Error && ["DOCUMENT_STORAGE_NOT_CONFIGURED", "DOCUMENT_STORAGE_CONFIGURATION_INVALID"].includes(error.message)) return NextResponse.json({ error: error.message }, { status: 503 });
  return NextResponse.json({ error: "BENEFICIARY_PHOTO_FAILED" }, { status: 500 });
}

export async function GET(_request: Request, context: { params: Promise<{ beneficiaryId: string }> }) {
  try {
    await requirePermission("beneficiaries:read");
    const { beneficiaryId } = await context.params;
    const beneficiary = await prisma.beneficiary.findUnique({ where: { id: beneficiaryId }, select: { photoStorageKey: true, photoMimeType: true, photoSizeBytes: true, photoSha256: true } });
    if (!beneficiary?.photoStorageKey || !beneficiary.photoMimeType || !beneficiary.photoSizeBytes || !beneficiary.photoSha256) return NextResponse.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
    const bytes = await getPrivateDocument(beneficiary.photoStorageKey);
    if (bytes.byteLength !== beneficiary.photoSizeBytes || createHash("sha256").update(bytes).digest("hex") !== beneficiary.photoSha256) return NextResponse.json({ error: "PHOTO_INTEGRITY_ERROR" }, { status: 500 });
    return new NextResponse(Buffer.from(bytes), { headers: {
      "Content-Type": beneficiary.photoMimeType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Referrer-Policy": "no-referrer",
    } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request, context: { params: Promise<{ beneficiaryId: string }> }) {
  let storedKey: string | null = null;
  try {
    const actor = await requirePermission("beneficiaries:manage");
    const { beneficiaryId } = await context.params;
    const beneficiary = await prisma.beneficiary.findUnique({ where: { id: beneficiaryId }, select: { id: true, photoStorageKey: true } });
    if (!beneficiary) return NextResponse.json({ error: "BENEFICIARY_NOT_FOUND" }, { status: 404 });
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data;")) return NextResponse.json({ error: "MULTIPART_REQUIRED" }, { status: 415 });
    const body = await readLimitedBytes(request, MAX_REQUEST_BYTES);
    if (!body) return NextResponse.json({ error: "UPLOAD_TOO_LARGE" }, { status: 413 });
    const form = await new Request(request.url, { method: "POST", headers: { "Content-Type": request.headers.get("content-type") ?? "" }, body: Buffer.from(body) }).formData();
    if (form.get("photoConsent") !== "true") return NextResponse.json({ error: "PHOTO_CONSENT_REQUIRED" }, { status: 400 });
    const candidate = form.get("file");
    if (!(candidate instanceof File)) return NextResponse.json({ error: "FILE_REQUIRED" }, { status: 400 });
    if (candidate.size < 12 || candidate.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "PHOTO_SIZE_INVALID" }, { status: 413 });
    const bytes = new Uint8Array(await candidate.arrayBuffer());
    if (!validateBeneficiaryPhoto(bytes, candidate.type)) return NextResponse.json({ error: "UNSUPPORTED_OR_INVALID_PHOTO" }, { status: 415 });

    const storageKey = "beneficiary-photos/" + beneficiaryId + "/" + randomUUID();
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    await putPrivateDocument(storageKey, bytes, candidate.type);
    storedKey = storageKey;
    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.beneficiary.findUnique({ where: { id: beneficiaryId }, select: { photoStorageKey: true } });
      if (!current) throw new Error("BENEFICIARY_NOT_FOUND");
      const result = await tx.beneficiary.update({ where: { id: beneficiaryId }, data: {
        photoStorageKey: storageKey, photoMimeType: candidate.type, photoSizeBytes: bytes.byteLength,
        photoSha256: sha256, photoConsentAt: new Date(), photoUploadedById: actor.id,
      }, select: { id: true, name: true, reference: true, photoConsentAt: true } });
      await tx.auditLog.create({ data: { action: current.photoStorageKey ? "UPDATE" : "CREATE", entityType: "BeneficiaryPhoto", entityId: beneficiaryId, actorId: actor.id,
        reason: "Photo du bénéficiaire téléversée avec consentement du responsable légal",
        after: { mimeType: candidate.type, sizeBytes: bytes.byteLength, sha256 } } });
      return { result, previousKey: current.photoStorageKey };
    });
    storedKey = null;
    if (updated.previousKey && updated.previousKey !== storageKey) await deletePrivateDocument(updated.previousKey).catch(() => undefined);
    return NextResponse.json({ photo: { ...updated.result, url: "/api/internal/beneficiaries/" + beneficiaryId + "/photo" } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (storedKey) await deletePrivateDocument(storedKey).catch(() => undefined);
    if (error instanceof Error && error.message === "BENEFICIARY_NOT_FOUND") return NextResponse.json({ error: error.message }, { status: 404 });
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ beneficiaryId: string }> }) {
  try {
    const actor = await requirePermission("beneficiaries:manage");
    const { beneficiaryId } = await context.params;
    const beneficiary = await prisma.beneficiary.findUnique({ where: { id: beneficiaryId }, select: { id: true, photoStorageKey: true } });
    if (!beneficiary) return NextResponse.json({ error: "BENEFICIARY_NOT_FOUND" }, { status: 404 });
    if (!beneficiary.photoStorageKey) return NextResponse.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
    await prisma.$transaction(async (tx) => {
      await tx.beneficiary.update({ where: { id: beneficiaryId }, data: {
        photoStorageKey: null, photoMimeType: null, photoSizeBytes: null, photoSha256: null, photoConsentAt: null, photoUploadedById: null,
      } });
      await tx.auditLog.create({ data: { action: "UPDATE", entityType: "BeneficiaryPhoto", entityId: beneficiaryId, actorId: actor.id,
        reason: "Suppression de la photo du bénéficiaire", after: { photoRemoved: true } } });
    });
    await deletePrivateDocument(beneficiary.photoStorageKey);
    return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return fail(error); }
}
