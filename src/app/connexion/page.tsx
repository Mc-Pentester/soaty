"use client";

import { useEffect, useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { resolveUiLanguage, type UiLanguage } from "@/lib/ui-language";

const copy = {
  fr: {
    title: "Espace membre",
    intro: "Connectez-vous à votre espace SOATY. Les membres de l’équipe utilisent les accès qui leur ont été attribués.",
    email: "Courriel", password: "Mot de passe", submit: "Se connecter", pending: "Connexion…",
    invalid: "Identifiants invalides ou compte désactivé.",
    unverified: "Confirmez votre adresse e-mail depuis le message envoyé par SOATY avant de vous connecter.",
    unavailable: "Connexion indisponible. Réessayez plus tard.",
    forgot: "Mot de passe oublié ?", supporter: "Vous soutenez SOATY ?", create: "Créer un compte donateur",
    optional: "Un compte est facultatif : vous pouvez faire un don sans vous inscrire.",
    languages: "Langue de l’interface",
  },
  ht: {
    title: "Espas manm",
    intro: "Konekte nan espas SOATY ou. Manm ekip la dwe itilize aksè yo te ba yo.",
    email: "Imèl", password: "Modpas", submit: "Konekte", pending: "Ap konekte…",
    invalid: "Enfòmasyon koneksyon yo pa kòrèk oswa kont lan dezaktive.",
    unverified: "Tanpri konfime adrès imèl ou nan mesaj SOATY voye ba ou anvan ou konekte.",
    unavailable: "Koneksyon an pa disponib. Eseye ankò pita.",
    forgot: "Ou bliye modpas ou?", supporter: "Èske w ap soutni SOATY?", create: "Kreye yon kont donatè",
    optional: "Ou pa oblije gen kont : ou ka fè yon don san ou pa enskri.",
    languages: "Lang koòdone a",
  },
  en: {
    title: "Member area",
    intro: "Sign in to your SOATY space. Team members must use the access credentials assigned to them.",
    email: "Email", password: "Password", submit: "Sign in", pending: "Signing in…",
    invalid: "Invalid credentials or disabled account.",
    unverified: "Please confirm your email address using the message sent by SOATY before signing in.",
    unavailable: "Sign-in is unavailable. Please try again later.",
    forgot: "Forgot your password?", supporter: "Supporting SOATY?", create: "Create a donor account",
    optional: "An account is optional: you can donate without signing up.",
    languages: "Interface language",
  },
} satisfies Record<UiLanguage, Record<string, string>>;

const languageNames: Record<UiLanguage, string> = { fr: "FR", ht: "Kreyòl", en: "EN" };

export default function ConnexionPage() {
  const [lang, setLang] = useState<UiLanguage>("fr");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const t = copy[lang];

  useEffect(() => {
    setLang(resolveUiLanguage(new URLSearchParams(window.location.search).get("lang")));
  }, []);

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
        setError(result?.error?.includes("EMAIL_NOT_VERIFIED") ? t.unverified : t.invalid);
        return;
      }
      window.location.assign(result.url || callbackUrl);
    } catch {
      setError(t.unavailable);
    } finally {
      setPending(false);
    }
  }

  return (
    <main style={{ maxWidth: 440, margin: "10vh auto", padding: 24 }}>
      <a href="/" aria-label="SOATY accueil" style={{ display: "inline-block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat" }} />
      <div role="group" aria-label={t.languages} style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
        {(Object.keys(languageNames) as UiLanguage[]).map((code) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}
            style={{ minHeight: 36, padding: "7px 11px", border: lang === code ? "2px solid #1764a4" : "1px solid #cbd9e6", borderRadius: 8, background: lang === code ? "#eaf3fb" : "#fff", color: "#145b96", fontWeight: 800 }}>
            {languageNames[code]}
          </button>
        ))}
      </div>
      <h1 style={{ fontSize: 32, marginTop: 28 }}>{t.title}</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>{t.intro}</p>
      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 16, marginTop: 28 }}>
        <label style={{ display: "grid", gap: 6 }}>
          {t.email}
          <input type="email" name="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          {t.password}
          <input type="password" name="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 12, border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit" }} />
        </label>
        {error ? <p role="alert" style={{ color: "#b42318", margin: 0 }}>{error}</p> : null}
        <button type="submit" disabled={pending} style={{ padding: 13, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700, cursor: pending ? "wait" : "pointer" }}>
          {pending ? t.pending : t.submit}
        </button>
      </form>
      <p style={{ fontSize: 13, marginTop: 14 }}><a href={`/mot-de-passe-oublie?lang=${lang}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{t.forgot}</a></p>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 22 }}>
        {t.supporter} <a href={`/inscription?lang=${lang}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{t.create}</a>.
      </p>
      <p style={{ color: "var(--muted)", fontSize: 12, marginTop: 12 }}>{t.optional}</p>
    </main>
  );
}
