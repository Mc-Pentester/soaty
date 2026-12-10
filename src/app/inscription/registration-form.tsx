"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const copy = {
  fr: {
    title: "Créer mon compte SOATY",
    intro: "Créez votre espace personnel. Une confirmation de votre adresse e-mail sera nécessaire avant la première connexion.",
    name: "Nom complet", email: "Adresse e-mail", password: "Mot de passe", confirm: "Confirmer le mot de passe",
    submit: "Créer mon compte", pending: "Création…", login: "Déjà un compte ? Se connecter",
    optional: "La création d’un compte est facultative : vous pouvez faire un don sans vous inscrire.",
    mismatch: "Les mots de passe ne correspondent pas.", short: "Le mot de passe doit contenir au moins 14 caractères.", nameInvalid: "Veuillez saisir un nom valide (2 à 120 caractères).", emailInvalid: "Veuillez saisir une adresse e-mail valide.", rateLimited: "Trop de tentatives. Attendez avant de réessayer.",
    duplicate: "Cette adresse e-mail possède déjà un compte. Connectez-vous ou demandez un nouvel e-mail de confirmation.",
    generic: "Inscription indisponible. Réessayez plus tard.",
    successTitle: "Vérifiez votre boîte e-mail.",
    successText: "Nous vous avons envoyé un lien de confirmation valable 24 heures. Consultez aussi vos courriers indésirables. Vous devez confirmer votre adresse avant de vous connecter.",
    resend: "Renvoyer l’e-mail de confirmation", resent: "Si ce compte existe et nécessite une confirmation, un nouvel e-mail a été envoyé.",
    goLogin: "Aller à la connexion",
  },
  ht: {
    title: "Kreye kont SOATY mwen",
    intro: "Kreye espas pèsonèl ou. Ou dwe konfime adrès imèl ou anvan premye koneksyon an.",
    name: "Non konplè", email: "Adrès imèl", password: "Modpas", confirm: "Konfime modpas la",
    submit: "Kreye kont mwen", pending: "Ap kreye…", login: "Ou deja gen yon kont? Konekte",
    optional: "Kreye kont pa obligatwa : ou ka fè yon don san ou pa enskri.",
    mismatch: "Modpas yo pa menm.", short: "Modpas la dwe gen omwen 14 karaktè.", nameInvalid: "Tanpri antre yon non ki valab (2 a 120 karaktè).", emailInvalid: "Tanpri antre yon adrès imèl ki valab.", rateLimited: "Twòp tantativ. Tanpri tann anvan ou eseye ankò.",
    duplicate: "Adrès imèl sa a deja gen yon kont. Konekte oswa mande yon lòt imèl konfimasyon.",
    generic: "Enskripsyon an pa disponib. Eseye ankò pita.",
    successTitle: "Verifye bwat imèl ou.",
    successText: "Nou voye yon lyen konfimasyon ki valab pandan 24 èdtan. Tcheke mesaj endezirab yo tou. Ou dwe konfime adrès la anvan ou konekte.",
    resend: "Voye imèl konfimasyon an ankò", resent: "Si kont sa a egziste epi li bezwen konfimasyon, yon lòt imèl voye.",
    goLogin: "Ale nan koneksyon",
  },
  en: {
    title: "Create my SOATY account",
    intro: "Create your personal space. You must verify your email address before signing in.",
    name: "Full name", email: "Email address", password: "Password", confirm: "Confirm password",
    submit: "Create my account", pending: "Creating…", login: "Already have an account? Sign in",
    optional: "An account is optional: you can donate without signing up.",
    mismatch: "The passwords do not match.", short: "Your password must contain at least 14 characters.", nameInvalid: "Enter a valid name (2–120 characters).", emailInvalid: "Enter a valid email address.", rateLimited: "Too many attempts. Please wait before trying again.",
    duplicate: "An account already exists for this email. Sign in or request another verification email.",
    generic: "Registration is unavailable. Please try again later.",
    successTitle: "Check your inbox.",
    successText: "We sent you a verification link valid for 24 hours. Check your spam folder too. You must verify your address before signing in.",
    resend: "Resend verification email", resent: "If this account exists and needs verification, a new email has been sent.",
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
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);
  const [resent, setResent] = useState(false);
  const [canResend, setCanResend] = useState(false);

  async function resendVerification() {
    setResending(true);
    setResent(false);
    try {
      const response = await fetch("/api/public/verification/resend", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, lang }),
      });
      if (response.ok) setResent(true);
      else { const result = await response.json().catch(() => ({})); setError(result.error === "RATE_LIMITED" ? t.rateLimited : t.generic); }
    } catch {
      setError(t.generic);
    } finally {
      setResending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setCanResend(false);
    if (password !== confirmation) { setError(t.mismatch); return; }
    if (password.length < 14) { setError(t.short); return; }
    setPending(true);
    try {
      const response = await fetch("/api/public/register", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, lang }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === "EMAIL_ALREADY_EXISTS") { setError(t.duplicate); setCanResend(true); }
        else if (result.error === "RATE_LIMITED") setError(t.rateLimited);
        else if (result.error === "VALIDATION_ERROR") {
          const fields = result.details?.fieldErrors ?? {};
          setError(fields.name?.length ? t.nameInvalid : fields.email?.length ? t.emailInvalid : fields.password?.length ? t.short : t.generic);
        }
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
            <button type="button" onClick={resendVerification} disabled={resending} style={{ marginTop: 12, padding: 12, border: "1px solid #176b4b", borderRadius: 7, color: "#176b4b", background: "white", fontWeight: 700 }}>{resending ? "…" : t.resend}</button>
            {resent ? <p role="status" style={{ color: "#176b4b", fontSize: 13 }}>{t.resent}</p> : null}
            <p><Link href={"/connexion?lang=" + lang} style={{ color: "#176b4b", fontWeight: 700 }}>{t.goLogin}</Link></p>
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
              {canResend ? <button type="button" onClick={resendVerification} disabled={resending} style={{ padding: 11, border: "1px solid #176b4b", borderRadius: 7, color: "#176b4b", background: "white", fontWeight: 700 }}>{resending ? "…" : t.resend}</button> : null}
              {resent ? <p role="status" style={{ color: "#176b4b", fontSize: 13 }}>{t.resent}</p> : null}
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
  width: "100%", padding: "12px 13px", border: "1px solid #dce4dc", borderRadius: 7,
  font: "14px 'DM Sans', Arial", color: "#17251f",
};
