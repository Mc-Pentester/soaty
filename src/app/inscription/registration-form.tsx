"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const copy = {
  fr: {
    title: "Créer mon compte SOATY",
    intro: "Créez votre espace personnel pour préparer le suivi de votre compte. Le suivi des dons et les reçus liés au compte ne sont pas encore disponibles.",
    name: "Nom complet", email: "Adresse e-mail", password: "Mot de passe", confirm: "Confirmer le mot de passe",
    submit: "Créer mon compte", pending: "Création…", login: "Déjà un compte ? Se connecter",
    optional: "La création d’un compte est facultative : vous pouvez faire un don sans vous inscrire. L’adresse e-mail n’est pas encore vérifiée automatiquement ; utilisez une adresse à laquelle vous avez accès.",
    mismatch: "Les mots de passe ne correspondent pas.",
    short: "Le mot de passe doit contenir au moins 14 caractères.",
    duplicate: "Cette adresse e-mail possède déjà un compte. Connectez-vous plutôt.",
    generic: "Inscription indisponible. Réessayez plus tard.",
    successTitle: "Votre compte a été créé.",
    successText: "Votre compte est créé. Vous pouvez vous connecter, mais le suivi des dons et les reçus liés au compte ne sont pas encore disponibles. L’adresse e-mail n’a pas été vérifiée automatiquement.",
    goLogin: "Aller à la connexion",
  },
  ht: {
    title: "Kreye kont SOATY mwen",
    intro: "Kreye espas pèsonèl ou. Swivi don ak resi ki konekte ak kont lan poko disponib.",
    name: "Non konplè", email: "Adrès imèl", password: "Modpas", confirm: "Konfime modpas la",
    submit: "Kreye kont mwen", pending: "Ap kreye…", login: "Ou deja gen yon kont? Konekte",
    optional: "Kreye kont pa obligatwa : ou ka fè yon don san ou pa enskri. Nou poko verifye adrès imèl la otomatikman ; itilize yon adrès ou ka jwenn.",
    mismatch: "Modpas yo pa menm.",
    short: "Modpas la dwe gen omwen 14 karaktè.",
    duplicate: "Adrès imèl sa a deja gen yon kont. Tanpri konekte.",
    generic: "Enskripsyon an pa disponib. Eseye ankò pita.",
    successTitle: "Kont ou kreye.",
    successText: "Kont ou kreye. Ou ka konekte, men swivi don ak resi ki konekte ak kont lan poko disponib. Nou poko verifye adrès imèl la otomatikman.",
    goLogin: "Ale nan koneksyon",
  },
  en: {
    title: "Create my SOATY account",
    intro: "Create your personal space. Donation history and account-linked receipts are not available yet.",
    name: "Full name", email: "Email address", password: "Password", confirm: "Confirm password",
    submit: "Create my account", pending: "Creating…", login: "Already have an account? Sign in",
    optional: "An account is optional: you can donate without signing up. Email addresses are not automatically verified yet; use an address you can access.",
    mismatch: "The passwords do not match.",
    short: "Your password must contain at least 14 characters.",
    duplicate: "An account already exists for this email. Please sign in.",
    generic: "Registration is unavailable. Please try again later.",
    successTitle: "Your account has been created.",
    successText: "Your account is created. You can sign in, but donation history and account-linked receipts are not available yet. Your email address has not been automatically verified.",
    goLogin: "Go to sign in",
  },
} as const;

export default function RegistrationForm({ lang }: { lang: keyof typeof copy }) {
  const t = copy[lang];
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError(t.mismatch);
      return;
    }
    if (password.length < 14) {
      setError(t.short);
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/public/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === "EMAIL_ALREADY_EXISTS") setError(t.duplicate);
        else if (result.error === "VALIDATION_ERROR") setError(t.short);
        else setError(t.generic);
        return;
      }
      setCreated(true);
    } catch {
      setError(t.generic);
    } finally {
      setPending(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "8vh 20px" }}>
      <section style={{ maxWidth: 460, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 28, boxShadow: "0 18px 55px #1b382012" }}>
        <Link href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 28 }} />
        {created ? (
          <div role="status">
            <h1 style={{ fontSize: 28, color: "#176b4b" }}>{t.successTitle}</h1>
            <p style={{ color: "#65736b", lineHeight: 1.7 }}>{t.successText}</p>
            <Link href={"/connexion?lang=" + lang} style={{ display: "inline-block", marginTop: 14, padding: "13px 18px", borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700, textDecoration: "none" }}>{t.goLogin}</Link>
          </div>
        ) : (
          <>
            <h1 style={{ fontSize: 28, margin: "0 0 8px", color: "#173b59" }}>{t.title}</h1>
            <p style={{ color: "#65736b", lineHeight: 1.6, fontSize: 13 }}>{t.intro}</p>
            <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 12, fontWeight: 700 }}>{t.name}
                <input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 12, fontWeight: 700 }}>{t.email}
                <input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} style={fieldStyle} />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 12, fontWeight: 700 }}>{t.password}
                <input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 12, fontWeight: 700 }}>{t.confirm}
                <input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} style={fieldStyle} />
              </label>
              {error ? <p role="alert" style={{ color: "#b42318", fontSize: 12, margin: 0 }}>{error}</p> : null}
              <button type="submit" disabled={pending} style={{ border: 0, borderRadius: 7, background: "#176b4b", color: "white", padding: 14, fontWeight: 800, cursor: pending ? "wait" : "pointer" }}>{pending ? t.pending : t.submit}</button>
            </form>
            <p style={{ color: "#65736b", fontSize: 12, lineHeight: 1.6, marginTop: 18 }}>{t.optional}</p>
            <p style={{ fontSize: 13, marginTop: 18 }}><Link href={"/connexion?lang=" + lang} style={{ color: "#176b4b", fontWeight: 700 }}>{t.login}</Link></p>
          </>
        )}
      </section>
    </main>
  );
}

const fieldStyle = {
  width: "100%",
  padding: "12px 13px",
  border: "1px solid #dce4dc",
  borderRadius: 7,
  font: "14px 'DM Sans', Arial",
  color: "#17251f",
};
