"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";

export default function ConnexionPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    try {
      const requestedCallback = new URLSearchParams(window.location.search).get("callbackUrl");
      const callbackUrl = requestedCallback && requestedCallback.startsWith("/") && !requestedCallback.startsWith("//") && !requestedCallback.includes("\\")
        ? requestedCallback
        : "/espace";
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl,
      });

      if (!result || result.error) {
        setError(result?.error?.includes("EMAIL_NOT_VERIFIED")
          ? "Confirmez votre adresse e-mail depuis le message envoyé par SOATY avant de vous connecter."
          : "Identifiants invalides ou compte désactivé.");
        return;
      }
      window.location.assign(result.url || callbackUrl);
    } catch {
      setError("Connexion indisponible. Réessayez plus tard.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
      <a href="/" aria-label="SOATY accueil" style={{ display: "inline-block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat" }} />
      <h1 style={{ fontSize: 32, marginTop: 36 }}>Espace membre</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>
        Connectez-vous à votre espace SOATY. Les membres de l’équipe utilisent les accès qui leur ont été attribués.
      </p>
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 16, marginTop: 28 }}>
        <label style={{ display: "grid", gap: 6 }}>
          Courriel
          <input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          Mot de passe
          <input type="password" name="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        {error ? <p role="alert" style={{ color: "#b42318", margin: 0 }}>{error}</p> : null}
        <button type="submit" disabled={pending} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700, cursor: pending ? "wait" : "pointer" }}>
          {pending ? "Connexion…" : "Se connecter"}
        </button>
      </form>
      <p style={{ fontSize: 13, marginTop: 14 }}><a href="/mot-de-passe-oublie" style={{ color: "var(--brand)", fontWeight: 700 }}>Mot de passe oublié ?</a></p>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 22 }}>
        Vous soutenez SOATY ? <a href="/inscription" style={{ color: "var(--brand)", fontWeight: 700 }}>Créer un compte donateur</a>.
      </p>
      <p style={{ color: "var(--muted)", fontSize: 12, marginTop: 12 }}>
        Un compte est facultatif : vous pouvez faire un don sans vous inscrire.
      </p>
    </main>
  );
}
