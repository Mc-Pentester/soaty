"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton({ label = "Déconnexion" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/" })}
      style={{ border: "1px solid #dce4dc", borderRadius: 7, padding: "11px 14px", background: "white", color: "#173b59", fontWeight: 700, cursor: "pointer" }}
    >
      {label}
    </button>
  );
}
