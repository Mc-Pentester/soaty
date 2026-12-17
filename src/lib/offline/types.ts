export const OFFLINE_DRAFT_TYPES = [
  "donation.draft",
  "campaign.draft",
  "beneficiary.draft",
] as const;

export type OfflineDraftType = (typeof OFFLINE_DRAFT_TYPES)[number];

export type EncryptedDraft = {
  id: string;
  ownerId: string;
  type: OfflineDraftType;
  ciphertext: string;
  iv: string;
  keyVersion: number;
  updatedAt: number;
};

export type OfflineOperation = {
  id: string;
  ownerId: string;
  type: OfflineDraftType;
  draftId: string;
  ciphertext: string;
  iv: string;
  keyVersion: number;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  status: "PENDING" | "CONFLICT" | "FAILED";
};

export type EncryptedDraftInput = {
  id?: string;
  ownerId: string;
  type: OfflineDraftType;
  ciphertext: string;
  iv: string;
  keyVersion: number;
};

export type OfflineSyncResult =
  | { status: "SYNCED" }
  | { status: "CONFLICT" }
  | { status: "RETRY"; retryAfterMs?: number };

export function isOfflineDraftType(value: unknown): value is OfflineDraftType {
  return typeof value === "string" &&
    (OFFLINE_DRAFT_TYPES as readonly string[]).includes(value);
}

export function validateEncryptedDraft(input: EncryptedDraftInput): void {
  if (!input.ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  if (!isOfflineDraftType(input.type)) throw new Error("OFFLINE_OPERATION_NOT_ALLOWED");
  if (!input.ciphertext.trim() || !input.iv.trim()) throw new Error("OFFLINE_ENCRYPTION_REQUIRED");
  if (!Number.isSafeInteger(input.keyVersion) || input.keyVersion < 1) {
    throw new Error("OFFLINE_KEY_VERSION_INVALID");
  }
  if (input.ciphertext.length > 1_000_000) throw new Error("OFFLINE_PAYLOAD_TOO_LARGE");
}

export function retryDelayMs(attempts: number): number {
  const safeAttempts = Math.max(0, Math.min(Math.floor(attempts), 10));
  return Math.min(5 * 60_000, 1_000 * 2 ** safeAttempts);
}
