import {
  type EncryptedDraft,
  type EncryptedDraftInput,
  type OfflineOperation,
  type OfflineSyncResult,
  validateEncryptedDraft,
  retryDelayMs,
} from "./types";

const DATABASE_NAME = "soaty-offline";
const DATABASE_VERSION = 1;
const DRAFTS_STORE = "encrypted-drafts";
const OUTBOX_STORE = "outbox";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        const drafts = db.createObjectStore(DRAFTS_STORE, { keyPath: "id" });
        drafts.createIndex("ownerId", "ownerId", { unique: false });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const outbox = db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
        outbox.createIndex("ownerId", "ownerId", { unique: false });
        outbox.createIndex("status_nextAttemptAt", ["status", "nextAttemptAt"], { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("OFFLINE_DATABASE_OPEN_FAILED"));
    request.onblocked = () => reject(new Error("OFFLINE_DATABASE_BLOCKED"));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("OFFLINE_DATABASE_REQUEST_FAILED"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("OFFLINE_TRANSACTION_ABORTED"));
    transaction.onerror = () => reject(transaction.error ?? new Error("OFFLINE_TRANSACTION_FAILED"));
  });
}

/** Stores ciphertext only. Encryption keys must never be persisted in this database. */
export async function saveEncryptedDraft(input: EncryptedDraftInput): Promise<EncryptedDraft> {
  validateEncryptedDraft(input);
  const now = Date.now();
  const draft: EncryptedDraft = {
    id: input.id ?? crypto.randomUUID(),
    ownerId: input.ownerId,
    type: input.type,
    ciphertext: input.ciphertext,
    iv: input.iv,
    keyVersion: input.keyVersion,
    updatedAt: now,
  };
  const operation: OfflineOperation = {
    id: crypto.randomUUID(),
    ownerId: input.ownerId,
    type: input.type,
    draftId: draft.id,
    ciphertext: input.ciphertext,
    iv: input.iv,
    keyVersion: input.keyVersion,
    createdAt: now,
    attempts: 0,
    nextAttemptAt: now,
    status: "PENDING",
  };

  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite");
    tx.objectStore(DRAFTS_STORE).put(draft);
    tx.objectStore(OUTBOX_STORE).add(operation);
    await transactionDone(tx);
    return draft;
  } finally {
    db.close();
  }
}

export async function listEncryptedDrafts(ownerId: string): Promise<EncryptedDraft[]> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction(DRAFTS_STORE, "readonly");
    const result = await requestResult(
      tx.objectStore(DRAFTS_STORE).index("ownerId").getAll(ownerId),
    );
    await transactionDone(tx);
    return result as EncryptedDraft[];
  } finally {
    db.close();
  }
}

/**
 * Sends only the authenticated user's encrypted draft operations.
 * The transport must call a server endpoint that re-checks the current session,
 * permissions and idempotency key. No financial action is supported here.
 */
export async function syncPendingDrafts(
  ownerId: string,
  send: (operation: OfflineOperation, idempotencyKey: string) => Promise<OfflineSyncResult>,
): Promise<{ synced: number; conflicts: number; deferred: number }> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, conflicts: 0, deferred: 0 };
  }

  const db = await openDatabase();
  let synced = 0;
  let conflicts = 0;
  let deferred = 0;
  try {
    const readTx = db.transaction(OUTBOX_STORE, "readonly");
    const all = await requestResult(
      readTx.objectStore(OUTBOX_STORE).index("ownerId").getAll(ownerId),
    ) as OfflineOperation[];
    await transactionDone(readTx);

    for (const operation of all
      .filter((item) => item.status === "PENDING" && item.nextAttemptAt <= Date.now())
      .sort((a, b) => a.createdAt - b.createdAt)) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        deferred += 1;
        break;
      }

      let result: OfflineSyncResult;
      try {
        result = await send(operation, operation.id);
      } catch {
        result = { status: "RETRY" };
      }

      const writeTx = db.transaction(OUTBOX_STORE, "readwrite");
      const store = writeTx.objectStore(OUTBOX_STORE);
      if (result.status === "SYNCED") {
        store.delete(operation.id);
        synced += 1;
      } else if (result.status === "CONFLICT") {
        store.put({ ...operation, status: "CONFLICT" });
        conflicts += 1;
      } else {
        const attempts = operation.attempts + 1;
        store.put({
          ...operation,
          attempts,
          nextAttemptAt: Date.now() + Math.max(
            1_000,
            Math.min(result.retryAfterMs ?? retryDelayMs(attempts), 30 * 60_000),
          ),
        });
        deferred += 1;
      }
      await transactionDone(writeTx);
    }
    return { synced, conflicts, deferred };
  } finally {
    db.close();
  }
}

/** Call on sign-out, account switch, or confirmed permission/session revocation. */
export async function purgeOfflineData(ownerId: string): Promise<void> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite");
    for (const name of [DRAFTS_STORE, OUTBOX_STORE]) {
      const store = tx.objectStore(name);
      const index = store.index("ownerId");
      const keys = await requestResult(index.getAllKeys(ownerId));
      for (const key of keys) store.delete(key);
    }
    await transactionDone(tx);
  } finally {
    db.close();
  }
}
