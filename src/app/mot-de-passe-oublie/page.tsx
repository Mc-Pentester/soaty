"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError("");
    try {
      const response = await fetch("/api/public/password-reset/request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, lang: "fr" }),
      });
      if (!response.ok) { setError(response.status === 429 ? "Trop de tentatives. Réessayez plus tard." : "Service indisponible. Réessayez plus tard."); return; }
      setSent(true);
    } catch { setError("Service indisponible. Réessayez plus tard."); }
    finally { setPending(false); }
  }
  return <main style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
    <Link href="/" aria-label="SOATY accueil" style={{ display: "inline-block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat" }} />
    <h1 style={{ fontSize: 30, marginTop: 32 }}>Mot de passe oublié</h1>
    {sent ? <p role="status" style={{ lineHeight: 1.7 }}>Si un compte actif correspond à cette adresse, un lien de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.</p> : <>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Saisissez l’adresse e-mail associée à votre compte SOATY.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
        <label style={{ display: "grid", gap: 6 }}>Adresse e-mail
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        {error ? <p role="alert" style={{ color: "#b42318" }}>{error}</p> : null}
        <button disabled={pending} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700 }}>{pending ? "Envoi…" : "Envoyer le lien"}</button>
      </form>
    </>}
    <p style={{ marginTop: 20 }}><Link href="/connexion" style={{ color: "var(--brand)", fontWeight: 700 }}>Retour à la connexion</Link></p>
  </main>;
}
