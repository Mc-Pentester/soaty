"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password !== confirmation) { setError("Les mots de passe ne correspondent pas."); return; }
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    if (!token) { setError("Lien invalide ou incomplet. Demandez un nouveau lien."); return; }
    setPending(true);
    try {
      const response = await fetch("/api/public/password-reset/confirm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error === "TOKEN_EXPIRED" ? "Ce lien a expiré. Demandez un nouveau lien." :
          result.error === "INVALID_OR_USED_TOKEN" ? "Ce lien est invalide ou a déjà été utilisé." :
          result.error === "RATE_LIMITED" ? "Trop de tentatives. Réessayez plus tard." : "Réinitialisation indisponible.");
        return;
      }
      setDone(true);
    } catch { setError("Réinitialisation indisponible. Réessayez plus tard."); }
    finally { setPending(false); }
  }
  return <main style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
    <Link href="/" aria-label="SOATY accueil" style={{ display: "inline-block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat" }} />
    <h1 style={{ fontSize: 30, marginTop: 32 }}>Créer un nouveau mot de passe</h1>
    {done ? <div role="status"><p>Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.</p><Link href="/connexion" style={{ color: "var(--brand)", fontWeight: 700 }}>Se connecter</Link></div> :
      <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
        <label style={{ display: "grid", gap: 6 }}>Nouveau mot de passe
          <input type="password" required minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        <label style={{ display: "grid", gap: 6 }}>Confirmer le mot de passe
          <input type="password" required minLength={14} maxLength={128} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        <p style={{ color: "var(--muted)", fontSize: 12 }}>14 caractères minimum.</p>
        {error ? <p role="alert" style={{ color: "#b42318" }}>{error}</p> : null}
        <button disabled={pending} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700 }}>{pending ? "Modification…" : "Enregistrer le mot de passe"}</button>
      </form>}
  </main>;
}
