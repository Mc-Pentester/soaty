import {
  type EncryptedDraft, type EncryptedDraftInput, type OfflineOperation,
  type OfflineSyncResult, type ServerEncryptedDraft, validateEncryptedDraft,
  retryDelayMs, isOfflineDraftType,
} from "./types";

const DATABASE_NAME = "soaty-offline";
const DATABASE_VERSION = 2;
const DRAFTS_STORE = "encrypted-drafts";
const OUTBOX_STORE = "outbox";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        const store = db.createObjectStore(DRAFTS_STORE, { keyPath: "id" });
        store.createIndex("ownerId", "ownerId", { unique: false });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const store = db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
        store.createIndex("ownerId", "ownerId", { unique: false });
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
function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("OFFLINE_TRANSACTION_ABORTED"));
    tx.onerror = () => reject(tx.error ?? new Error("OFFLINE_TRANSACTION_FAILED"));
  });
}

/** Only encrypted envelopes are persisted; encryption keys never enter IndexedDB. */
export async function saveEncryptedDraft(input: EncryptedDraftInput): Promise<EncryptedDraft> {
  validateEncryptedDraft(input);
  const now = Date.now();
  const id = input.id ?? crypto.randomUUID();
  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite");
    const done = transactionDone(tx);
    const drafts = tx.objectStore(DRAFTS_STORE);
    const previous = await requestResult(drafts.get(id)) as EncryptedDraft | undefined;
    if (previous && previous.ownerId !== input.ownerId) {
      tx.abort();
      await done.catch(() => undefined);
      throw new Error("OFFLINE_OWNER_MISMATCH");
    }
    const serverVersion = previous?.serverVersion ?? 0;
    const draft: EncryptedDraft = { id, ownerId: input.ownerId, type: input.type,
      ciphertext: input.ciphertext, iv: input.iv, keyVersion: input.keyVersion,
      updatedAt: now, serverVersion };
    const operationId = crypto.randomUUID();
    const operation: OfflineOperation = { id: operationId, idempotencyKey: operationId,
      ownerId: input.ownerId, type: input.type, draftId: id, ciphertext: input.ciphertext,
      iv: input.iv, keyVersion: input.keyVersion, baseVersion: serverVersion,
      createdAt: now, attempts: 0, nextAttemptAt: now, status: "PENDING" };
    drafts.put(draft);
    tx.objectStore(OUTBOX_STORE).add(operation);
    await done;
    return draft;
  } finally { db.close(); }
}

export async function listEncryptedDrafts(ownerId: string): Promise<EncryptedDraft[]> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction(DRAFTS_STORE, "readonly"); const done = transactionDone(tx);
    const result = await requestResult(tx.objectStore(DRAFTS_STORE).index("ownerId").getAll(ownerId));
    await done;
    return (result as EncryptedDraft[]).map(d => ({ ...d, serverVersion: Number.isSafeInteger(d.serverVersion) ? d.serverVersion : 0 }));
  } finally { db.close(); }
}

export async function listOfflineConflicts(ownerId: string): Promise<OfflineOperation[]> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction(OUTBOX_STORE, "readonly"); const done = transactionDone(tx);
    const all = await requestResult(tx.objectStore(OUTBOX_STORE).index("ownerId").getAll(ownerId)) as OfflineOperation[];
    await done; return all.filter(item => item.status === "CONFLICT");
  } finally { db.close(); }
}

export async function syncPendingDrafts(
  ownerId: string, send: (operation: OfflineOperation) => Promise<OfflineSyncResult>,
): Promise<{ synced: number; conflicts: number; deferred: number; blocked: number }> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  if (typeof navigator !== "undefined" && !navigator.onLine) return { synced: 0, conflicts: 0, deferred: 0, blocked: 0 };
  const db = await openDatabase();
  let synced = 0, conflicts = 0, deferred = 0, blocked = 0;
  const pausedDrafts = new Set<string>();
  try {
    const readTx = db.transaction(OUTBOX_STORE, "readonly"); const readDone = transactionDone(readTx);
    const all = await requestResult(readTx.objectStore(OUTBOX_STORE).index("ownerId").getAll(ownerId)) as OfflineOperation[];
    await readDone;
    const pending = all.filter(item => item.status === "PENDING" && item.nextAttemptAt <= Date.now())
      .map(item => ({ ...item, idempotencyKey: item.idempotencyKey || item.id, baseVersion: Number.isSafeInteger(item.baseVersion) ? item.baseVersion : 0 }))
      .sort((a,b) => a.createdAt - b.createdAt);

    for (const queuedOperation of pending) {
      if (pausedDrafts.has(queuedOperation.draftId)) { deferred++; continue; }
      if (typeof navigator !== "undefined" && !navigator.onLine) { deferred++; break; }
      const currentTx = db.transaction(OUTBOX_STORE, "readonly");
      const currentDone = transactionDone(currentTx);
      const latest = await requestResult(currentTx.objectStore(OUTBOX_STORE).get(queuedOperation.id)) as OfflineOperation | undefined;
      await currentDone;
      if (!latest || latest.status !== "PENDING") continue;
      const operation: OfflineOperation = {
        ...latest,
        idempotencyKey: latest.idempotencyKey || latest.id,
        baseVersion: Number.isSafeInteger(latest.baseVersion) ? latest.baseVersion : 0,
      };
      let result: OfflineSyncResult;
      try { result = await send(operation); } catch { result = { status: "RETRY" }; }

      const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite");
      const done = transactionDone(tx); const outbox = tx.objectStore(OUTBOX_STORE); const drafts = tx.objectStore(DRAFTS_STORE);
      if (result.status === "SYNCED") {
        outbox.delete(operation.id);
        const draft = await requestResult(drafts.get(operation.draftId)) as EncryptedDraft | undefined;
        if (draft?.ownerId === ownerId) drafts.put({ ...draft, serverVersion: result.version });
        const queued = await requestResult(outbox.index("ownerId").getAll(ownerId)) as OfflineOperation[];
        for (const later of queued) {
          if (later.draftId === operation.draftId && later.status === "PENDING" &&
              later.id !== operation.id && (later.baseVersion ?? 0) === operation.baseVersion) {
            outbox.put({ ...later, baseVersion: result.version });
          }
        }
        synced++;
      } else if (result.status === "CONFLICT") {
        outbox.put({ ...operation, status: "CONFLICT", serverVersion: result.currentVersion });
        pausedDrafts.add(operation.draftId); conflicts++;
      } else if (result.status === "FORBIDDEN" || result.status === "FAILED") {
        outbox.put({ ...operation, status: result.status === "FORBIDDEN" ? "BLOCKED" : "FAILED" });
        pausedDrafts.add(operation.draftId); blocked++;
      } else {
        const attempts = operation.attempts + 1;
        outbox.put({ ...operation, attempts, nextAttemptAt: Date.now() +
          Math.max(1_000, Math.min(result.retryAfterMs ?? retryDelayMs(attempts), 30 * 60_000)) });
        pausedDrafts.add(operation.draftId);
        deferred++;
      }
      await done;
    }
    return { synced, conflicts, deferred, blocked };
  } finally { db.close(); }
}

export type OfflineConflictResolution =
  | { strategy: "KEEP_LOCAL"; serverVersion: number }
  | { strategy: "USE_SERVER"; serverDraft: ServerEncryptedDraft };

/** Requires an explicit choice; neither side of a conflict is silently discarded. */
export async function resolveOfflineConflict(ownerId: string, draftId: string, resolution: OfflineConflictResolution): Promise<void> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite"); const done = transactionDone(tx);
    const drafts = tx.objectStore(DRAFTS_STORE), outbox = tx.objectStore(OUTBOX_STORE);
    const local = await requestResult(drafts.get(draftId)) as EncryptedDraft | undefined;
    if (!local || local.ownerId !== ownerId) { tx.abort(); await done.catch(() => undefined); throw new Error("OFFLINE_DRAFT_NOT_FOUND"); }
    const queued = await requestResult(outbox.index("ownerId").getAll(ownerId)) as OfflineOperation[];
    const related = queued.filter(item => item.draftId === draftId);
    if (!related.some(item => item.status === "CONFLICT")) { tx.abort(); await done.catch(() => undefined); throw new Error("OFFLINE_CONFLICT_NOT_FOUND"); }

    if (resolution.strategy === "USE_SERVER") {
      const remote = resolution.serverDraft;
      if (remote.draftId !== draftId || remote.type !== local.type || !isOfflineDraftType(remote.type) ||
          !Number.isSafeInteger(remote.version) || remote.version < 1 || !remote.ciphertext || !remote.iv ||
          !Number.isSafeInteger(remote.keyVersion) || remote.keyVersion < 1) {
        tx.abort(); await done.catch(() => undefined); throw new Error("OFFLINE_SERVER_DRAFT_INVALID");
      }
      drafts.put({ ...local, ciphertext: remote.ciphertext, iv: remote.iv, keyVersion: remote.keyVersion,
        serverVersion: remote.version, updatedAt: Date.now() });
      for (const item of related) outbox.delete(item.id);
    } else {
      if (!Number.isSafeInteger(resolution.serverVersion) || resolution.serverVersion < 0) {
        tx.abort(); await done.catch(() => undefined); throw new Error("OFFLINE_SERVER_VERSION_INVALID");
      }
      for (const item of related.sort((a,b) => a.createdAt - b.createdAt)) {
        const nextId = crypto.randomUUID(); outbox.delete(item.id);
        outbox.add({ ...item, id: nextId, idempotencyKey: nextId, baseVersion: resolution.serverVersion,
          attempts: 0, nextAttemptAt: Date.now(), status: "PENDING", serverVersion: undefined });
      }
      drafts.put({ ...local, serverVersion: resolution.serverVersion });
    }
    await done;
  } finally { db.close(); }
}

export async function purgeOfflineData(ownerId: string): Promise<void> {
  if (!ownerId.trim()) throw new Error("OFFLINE_OWNER_REQUIRED");
  const db = await openDatabase();
  try {
    const tx = db.transaction([DRAFTS_STORE, OUTBOX_STORE], "readwrite"); const done = transactionDone(tx);
    const stores = [tx.objectStore(DRAFTS_STORE), tx.objectStore(OUTBOX_STORE)];
    const requests = stores.map(store => requestResult(store.index("ownerId").getAllKeys(ownerId)));
    const keys = await Promise.all(requests);
    stores.forEach((store,index) => keys[index].forEach(key => store.delete(key)));
    await done;
  } finally { db.close(); }
}
