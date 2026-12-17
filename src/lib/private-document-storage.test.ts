import { describe, expect, it } from "vitest";
import { safeDocumentName, validateBeneficiaryPhoto, validateExpenseDocument } from "./private-document-storage";

describe("private expense document validation", () => {
  it("accepts PDF, JPEG and PNG only when their signatures match", () => {
    expect(validateExpenseDocument(new TextEncoder().encode("%PDF-1.7 sample"), "application/pdf")).toBe(true);
    expect(validateExpenseDocument(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]), "image/jpeg")).toBe(true);
    expect(validateExpenseDocument(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toBe(true);
  });
  it("rejects mismatched, unsupported and oversized files", () => {
    expect(validateExpenseDocument(new TextEncoder().encode("<html>xx"), "application/pdf")).toBe(false);
    expect(validateExpenseDocument(new TextEncoder().encode("%PDF-1.7"), "text/html")).toBe(false);
    expect(validateExpenseDocument(new Uint8Array(10 * 1024 * 1024 + 1), "image/png")).toBe(false);
  });
  it("normalizes file names and removes path traversal", () => {
    expect(safeDocumentName("../../facture.pdf")).toBe(".._.._facture.pdf");
    expect(safeDocumentName("  \u0000  ")).toBe("justificatif");
  });
});


describe("private beneficiary photo validation", () => {
  it("accepts JPEG, PNG and WebP signatures", () => {
    expect(validateBeneficiaryPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7]), "image/jpeg")).toBe(true);
    expect(validateBeneficiaryPhoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), "image/png")).toBe(true);
    expect(validateBeneficiaryPhoto(new TextEncoder().encode("RIFF0000WEBP"), "image/webp")).toBe(true);
  });
  it("rejects unsupported, mismatched and oversized images", () => {
    expect(validateBeneficiaryPhoto(new TextEncoder().encode("<svg></svg>"), "image/svg+xml")).toBe(false);
    expect(validateBeneficiaryPhoto(new TextEncoder().encode("not-an-image"), "image/jpeg")).toBe(false);
    expect(validateBeneficiaryPhoto(new Uint8Array(5 * 1024 * 1024 + 1), "image/png")).toBe(false);
  });
});
