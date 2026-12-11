"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { resolveUiLanguage, type UiLanguage } from "@/lib/ui-language";

const copy = {
  fr: {
    title: "Mot de passe oublié", intro: "Saisissez l’adresse e-mail associée à votre compte SOATY.",
    email: "Adresse e-mail", send: "Envoyer le lien", pending: "Envoi…", back: "Retour à la connexion",
    success: "Si un compte actif correspond à cette adresse, un lien de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.",
    limited: "Trop de tentatives. Réessayez plus tard.", unavailable: "Service indisponible. Réessayez plus tard.",
    language: "Langue de l’interface",
  },
  ht: {
    title: "Modpas bliye", intro: "Antre adrès imèl ki asosye ak kont SOATY ou a.",
    email: "Adrès imèl", send: "Voye lyen an", pending: "Ap voye…", back: "Retounen nan koneksyon",
    success: "Si gen yon kont aktif ki asosye ak adrès sa a, nou voye yon lyen pou chanje modpas la. Tcheke mesaj endezirab yo tou.",
    limited: "Twòp tantativ. Eseye ankò pita.", unavailable: "Sèvis la pa disponib. Eseye ankò pita.",
    language: "Lang koòdone a",
  },
  en: {
    title: "Forgot password", intro: "Enter the email address associated with your SOATY account.",
    email: "Email address", send: "Send reset link", pending: "Sending…", back: "Back to sign in",
    success: "If an active account matches this address, a password reset link has been sent. Please also check your spam folder.",
    limited: "Too many attempts. Please try again later.", unavailable: "Service unavailable. Please try again later.",
    language: "Interface language",
  },
} satisfies Record<UiLanguage, Record<string, string>>;

const languageNames: Record<UiLanguage, string> = { fr: "FR", ht: "Kreyòl", en: "EN" };

export default function ForgotPasswordPage() {
  const [lang, setLang] = useState<UiLanguage>("fr");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const t = copy[lang];

  useEffect(() => {
    setLang(resolveUiLanguage(new URLSearchParams(window.location.search).get("lang")));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/public/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, lang }),
      });
      if (!response.ok) {
        setError(response.status === 429 ? t.limited : t.unavailable);
        return;
      }
      setSent(true);
    } catch {
      setError(t.unavailable);
    } finally {
      setPending(false);
    }
  }

  return (
    <main style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
      <Link href="/" aria-label="SOATY accueil" style={{ display: "inline-block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat" }} />
      <div role="group" aria-label={t.language} style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
        {(Object.keys(languageNames) as UiLanguage[]).map((code) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}
            style={{ minHeight: 36, padding: "7px 11px", border: lang === code ? "2px solid #1764a4" : "1px solid #cbd9e6", borderRadius: 8, background: lang === code ? "#eaf3fb" : "#fff", color: "#145b96", fontWeight: 800 }}>
            {languageNames[code]}
          </button>
        ))}
      </div>
      <h1 style={{ fontSize: 30, marginTop: 32 }}>{t.title}</h1>
      {sent ? <p role="status" style={{ lineHeight: 1.7 }}>{t.success}</p> : <>
        <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>{t.intro}</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
          <label style={{ display: "grid", gap: 6 }}>{t.email}
            <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
          </label>
          {error ? <p role="alert" style={{ color: "#b42318" }}>{error}</p> : null}
          <button disabled={pending} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700 }}>{pending ? t.pending : t.send}</button>
        </form>
      </>}
      <p style={{ marginTop: 20 }}><Link href={`/connexion?lang=${lang}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{t.back}</Link></p>
    </main>
  );
}
