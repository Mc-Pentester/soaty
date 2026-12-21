"use client";

import { useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";

const fieldStyle = { width: "100%", padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", boxSizing: "border-box" as const };

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (newPassword !== confirmation) { setError("Les deux nouveaux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/member/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json() as { error?: string; success?: boolean };
      if (!response.ok) {
        const messages: Record<string, string> = {
          CURRENT_PASSWORD_INVALID: "Le mot de passe actuel est incorrect.",
          RATE_LIMITED: "Trop de tentatives. Réessayez plus tard.",
          VALIDATION_ERROR: "Le nouveau mot de passe doit contenir au moins 14 caractères.",
          PASSWORD_CHANGE_CONFLICT: "Le mot de passe a été modifié entre-temps. Reconnectez-vous et réessayez.",
        };
        throw new Error(messages[data.error ?? ""] ?? "Impossible de modifier le mot de passe.");
      }
      setMessage("Mot de passe modifié. Pour votre sécurité, toutes les sessions ont été fermées. Reconnectez-vous avec votre nouveau mot de passe.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      window.setTimeout(() => { void signOut({ callbackUrl: "/connexion" }); }, 1800);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur réseau. Réessayez.");
    } finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 520, margin: "8vh auto", padding: 24 }}>
    <a href="/espace" style={{ color: "var(--brand)" }}>← Retour à mon espace</a>
    <h1 style={{ color: "#173b59", fontSize: 30, marginTop: 24 }}>Changer mon mot de passe</h1>
    <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Vous pouvez modifier votre mot de passe à tout moment. Choisissez au moins 14 caractères.</p>
    <form onSubmit={submit} style={{ display: "grid", gap: 16, marginTop: 24 }}>
      <label style={{ display: "grid", gap: 6 }}>Mot de passe actuel
        <input required type="password" autoComplete="current-password" maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} style={fieldStyle} />
      </label>
      <label style={{ display: "grid", gap: 6 }}>Nouveau mot de passe
        <input required type="password" autoComplete="new-password" minLength={14} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} style={fieldStyle} />
      </label>
      <label style={{ display: "grid", gap: 6 }}>Confirmer le nouveau mot de passe
        <input required type="password" autoComplete="new-password" minLength={14} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} style={fieldStyle} />
      </label>
      {error ? <p role="alert" style={{ color: "#b42318" }}>{error}</p> : null}
      {message ? <p role="status" style={{ color: "#176b4b" }}>{message}</p> : null}
      <button type="submit" disabled={busy} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700 }}>{busy ? "Modification…" : "Enregistrer le nouveau mot de passe"}</button>
    </form>
  </main>;
}
