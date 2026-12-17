"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    // Do not register in development: it can interfere with Next.js HMR assets.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    const isSecureContext = window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!isSecureContext) return;

    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // PWA registration is optional; the online application must remain usable.
    });
  }, []);

  return null;
}
