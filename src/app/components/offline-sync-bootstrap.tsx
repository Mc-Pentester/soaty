"use client";

import { useEffect, useState } from "react";
import {
  fetchServerOfflineDrafts,
  startOfflineSync,
} from "@/lib/offline/http-transport";
import {
  listOfflineConflicts,
  resolveOfflineConflict,
} from "@/lib/offline/indexed-db";
import type { OfflineOperation } from "@/lib/offline/types";

export function OfflineSyncBootstrap() {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<OfflineOperation[]>([]);
  const [resolving, setResolving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let activeOwnerId: string | null = null;
    let stopSync: (() => void) | null = null;

    const refreshConflicts = async (id: string) => {
      try {
        const rows = await listOfflineConflicts(id);
        if (!stopped && activeOwnerId === id) setConflicts(rows);
      } catch {
        // Keep local data intact if IndexedDB is temporarily unavailable.
      }
    };

    const checkSession = async () => {
      try {
        const response = await fetch("/api/auth/session", {
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const session = await response.json() as { user?: { id?: string } };
        const nextOwnerId = typeof session.user?.id === "string" ? session.user.id : null;
        if (stopped || nextOwnerId === activeOwnerId) return;
        stopSync?.();
        stopSync = null;
        activeOwnerId = nextOwnerId;
        setOwnerId(nextOwnerId);
        setConflicts([]);
        if (nextOwnerId) {
          await refreshConflicts(nextOwnerId);
          stopSync = startOfflineSync(nextOwnerId, () => { void refreshConflicts(nextOwnerId); });
        }
      } catch {
        // A temporary session/network failure must not erase or reassign local drafts.
      }
    };

    void checkSession();
    const timer = window.setInterval(() => { void checkSession(); }, 60_000);
    window.addEventListener("focus", checkSession);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", checkSession);
      stopSync?.();
    };
  }, []);

  const resolveConflict = async (conflict: OfflineOperation, strategy: "KEEP_LOCAL" | "USE_SERVER") => {
    if (!ownerId || resolving) return;
    if (strategy === "USE_SERVER" &&
        !window.confirm("Remplacer le brouillon local et ses modifications en attente par la version serveur ?")) return;
    setResolving(conflict.draftId);
    setError(null);
    try {
      if (strategy === "KEEP_LOCAL") {
        if (!Number.isSafeInteger(conflict.serverVersion)) throw new Error("Version serveur indisponible.");
        await resolveOfflineConflict(ownerId, conflict.draftId, {
          strategy: "KEEP_LOCAL",
          serverVersion: conflict.serverVersion as number,
        });
      } else {
        const serverDrafts = await fetchServerOfflineDrafts(conflict.draftId);
        const serverDraft = serverDrafts.find(item => item.draftId === conflict.draftId);
        if (!serverDraft) throw new Error("La version serveur de ce brouillon est introuvable ou n'est plus autorisée.");
        await resolveOfflineConflict(ownerId, conflict.draftId, { strategy: "USE_SERVER", serverDraft });
      }
      setConflicts(await listOfflineConflicts(ownerId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de résoudre ce conflit.");
    } finally {
      setResolving(null);
    }
  };

  return conflicts.length > 0 ? (
    <aside className="offline-conflict-panel" aria-live="polite" aria-labelledby="offline-conflict-title">
      <h2 id="offline-conflict-title">Conflits de synchronisation ({conflicts.length})</h2>
      <p>Les brouillons locaux sont conservés. Choisissez explicitement quelle version garder.</p>
      {error ? <p role="alert">{error}</p> : null}
      <ul>
        {conflicts.map(conflict => (
          <li key={conflict.id}>
            <span>{conflict.type} · version serveur {conflict.serverVersion ?? "inconnue"}</span>
            <button type="button" disabled={resolving !== null} onClick={() => void resolveConflict(conflict, "KEEP_LOCAL")}>
              {resolving === conflict.draftId ? "Résolution…" : "Garder ma version"}
            </button>
            <button type="button" disabled={resolving !== null || conflict.serverVersion === 0} onClick={() => void resolveConflict(conflict, "USE_SERVER")}>
              Utiliser la version serveur
            </button>
          </li>
        ))}
      </ul>
    </aside>
  ) : null;
}
