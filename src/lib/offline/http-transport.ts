import {
  type OfflineOperation,
  type OfflineSyncResult,
  type ServerEncryptedDraft,
  isOfflineDraftType,
} from "./types";
import { syncPendingDrafts } from "./indexed-db";

type ApiOperationResult =
  | { status: "SYNCED"; version: number }
  | { status: "CONFLICT"; currentVersion: number }
  | { status: "FORBIDDEN" }
  | { status: "REPLAYED"; original: ApiOperationResult };

function normalizeResult(value: ApiOperationResult): OfflineSyncResult {
  if (value.status === "REPLAYED") return normalizeResult(value.original);
  if (value.status === "SYNCED" && Number.isSafeInteger(value.version) && value.version > 0) {
    return { status: "SYNCED", version: value.version };
  }
  if (value.status === "CONFLICT" && Number.isSafeInteger(value.currentVersion)) {
    return { status: "CONFLICT", currentVersion: value.currentVersion };
  }
  if (value.status === "FORBIDDEN") return { status: "FORBIDDEN" };
  return { status: "FAILED" };
}

async function sendOperation(operation: OfflineOperation): Promise<OfflineSyncResult> {
  const response = await fetch("/api/sync/offline", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operations: [{
      idempotencyKey: operation.idempotencyKey || operation.id,
      draftId: operation.draftId,
      type: operation.type,
      baseVersion: operation.baseVersion ?? 0,
      ciphertext: operation.ciphertext,
      iv: operation.iv,
      keyVersion: operation.keyVersion,
    }] }),
  });

  if (response.status === 401) return { status: "RETRY" };
  if (response.status === 403) {
    const payload = await response.json().catch(() => null) as { results?: ApiOperationResult[] } | null;
    if (payload?.results?.[0]?.status === "FORBIDDEN") return { status: "FORBIDDEN" };
    return { status: "FORBIDDEN" };
  }
  if ([408, 425, 429].includes(response.status) || response.status >= 500) {
    const seconds = Number(response.headers.get("Retry-After"));
    return { status: "RETRY", ...(Number.isFinite(seconds) && seconds > 0 ? { retryAfterMs: seconds * 1_000 } : {}) };
  }
  if (!response.ok) return { status: "FAILED" };
  const payload = await response.json() as { results?: ApiOperationResult[] };
  const result = payload.results?.[0];
  return result ? normalizeResult(result) : { status: "FAILED" };
}

/** Authenticated same-origin transport to the PostgreSQL-backed sync API. */
export function syncOfflineDrafts(ownerId: string) {
  return syncPendingDrafts(ownerId, sendOperation);
}

/** Fetches only encrypted drafts authorized for the current server session. */
export async function fetchServerOfflineDrafts(draftId?: string): Promise<ServerEncryptedDraft[]> {
  const endpoint = draftId
    ? `/api/sync/offline?draftId=${encodeURIComponent(draftId)}`
    : "/api/sync/offline";
  const response = await fetch(endpoint, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (response.status === 401 || response.status === 403) throw new Error("OFFLINE_SYNC_ACCESS_REVOKED");
  if (!response.ok) throw new Error("OFFLINE_SERVER_READ_FAILED");
  const payload = await response.json() as { drafts?: unknown };
  if (!Array.isArray(payload.drafts)) throw new Error("OFFLINE_SERVER_RESPONSE_INVALID");
  return payload.drafts.map((item): ServerEncryptedDraft => {
    if (!item || typeof item !== "object") throw new Error("OFFLINE_SERVER_DRAFT_INVALID");
    const draft = item as Record<string, unknown>;
    if (typeof draft.draftId !== "string" || !isOfflineDraftType(draft.type) ||
        typeof draft.ciphertext !== "string" || typeof draft.iv !== "string" ||
        !Number.isSafeInteger(draft.keyVersion) || !Number.isSafeInteger(draft.version) ||
        typeof draft.updatedAt !== "string") throw new Error("OFFLINE_SERVER_DRAFT_INVALID");
    return { draftId: draft.draftId, type: draft.type, ciphertext: draft.ciphertext,
      iv: draft.iv, keyVersion: draft.keyVersion as number,
      version: draft.version as number, updatedAt: draft.updatedAt };
  });
}

/**
 * Starts automatic retries while the authenticated application is open.
 * The interval only retries due outbox entries; backoff remains persisted in IndexedDB.
 */
export function startOfflineSync(ownerId: string, onResult?: (result: Awaited<ReturnType<typeof syncOfflineDrafts>>) => void) {
  let inFlight: Promise<void> | null = null;
  const run = () => {
    if (inFlight || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    inFlight = syncOfflineDrafts(ownerId)
      .then((result) => { onResult?.(result); })
      .catch(() => { /* Network failures stay queued for the next retry. */ })
      .finally(() => { inFlight = null; });
  };
  run();
  window.addEventListener("online", run);
  const interval = window.setInterval(run, 30_000);
  return () => {
    window.removeEventListener("online", run);
    window.clearInterval(interval);
  };
}
