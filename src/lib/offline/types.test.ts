import { describe, expect, it } from "vitest";
import {
  isOfflineDraftType,
  retryDelayMs,
  validateEncryptedDraft,
  type EncryptedDraftInput,
} from "./types";

const validDraft: EncryptedDraftInput = {
  ownerId: "member-123",
  type: "donation.draft",
  ciphertext: "base64-ciphertext",
  iv: "base64-iv",
  keyVersion: 1,
};

describe("offline encrypted draft policy", () => {
  it("allows only the three explicitly supported draft categories", () => {
    expect(isOfflineDraftType("donation.draft")).toBe(true);
    expect(isOfflineDraftType("campaign.draft")).toBe(true);
    expect(isOfflineDraftType("beneficiary.draft")).toBe(true);
    expect(isOfflineDraftType("payment.confirm")).toBe(false);
    expect(isOfflineDraftType("treasury.approve")).toBe(false);
    expect(isOfflineDraftType("expense.disburse")).toBe(false);
  });

  it("requires encrypted payload material and a valid key version", () => {
    expect(() => validateEncryptedDraft(validDraft)).not.toThrow();
    expect(() => validateEncryptedDraft({ ...validDraft, ciphertext: "" }))
      .toThrow("OFFLINE_ENCRYPTION_REQUIRED");
    expect(() => validateEncryptedDraft({ ...validDraft, iv: "" }))
      .toThrow("OFFLINE_ENCRYPTION_REQUIRED");
    expect(() => validateEncryptedDraft({ ...validDraft, keyVersion: 0 }))
      .toThrow("OFFLINE_KEY_VERSION_INVALID");
  });

  it("requires an owner scope and limits payload size", () => {
    expect(() => validateEncryptedDraft({ ...validDraft, ownerId: " " }))
      .toThrow("OFFLINE_OWNER_REQUIRED");
    expect(() => validateEncryptedDraft({ ...validDraft, ciphertext: "x".repeat(1_000_001) }))
      .toThrow("OFFLINE_PAYLOAD_TOO_LARGE");
  });

  it("uses capped exponential retry delays", () => {
    expect(retryDelayMs(0)).toBe(1_000);
    expect(retryDelayMs(1)).toBe(2_000);
    expect(retryDelayMs(3)).toBe(8_000);
    expect(retryDelayMs(10)).toBe(300_000);
    expect(retryDelayMs(100)).toBe(300_000);
  });
});
