"use client";

import { useEffect } from "react";
import { startOfflineSync } from "@/lib/offline/http-transport";

/** Starts the encrypted outbox worker only after a valid NextAuth session is found. */
export function OfflineSyncBootstrap() {
  useEffect(() => {
    let stopped = false;
    let activeOwnerId: string | null = null;
    let stopSync: (() => void) | null = null;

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
        if (nextOwnerId) stopSync = startOfflineSync(nextOwnerId);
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

  return null;
}
