"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const isSecureContext = window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!isSecureContext) return;

    let cancelled = false;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (!cancelled) void registration.update().catch(() => undefined);
      })
      .catch(() => {
        // PWA registration is optional; the online application must remain usable.
      });

    return () => { cancelled = true; };
  }, []);

  return null;
}
