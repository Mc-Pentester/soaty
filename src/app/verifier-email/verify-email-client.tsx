"use client";

import Link from "next/link";
import { useState } from "react";

const copy = {
  fr: {
    title: "Confirmer mon adresse e-mail", intro: "Appuyez sur le bouton pour confirmer votre adresse et activer votre espace donateur.",
    confirm: "Confirmer mon adresse", pending: "Vérification…", success: "Votre adresse e-mail est vérifiée. Vous pouvez maintenant vous connecter.",
    expired: "Ce lien a expiré. Demandez un nouvel e-mail de confirmation depuis l’inscription.",
    invalid: "Ce lien est invalide ou a déjà été utilisé.", limited: "Trop de tentatives de vérification. Attendez avant de réessayer.", error: "Vérification indisponible. Réessayez plus tard.",
    login: "Se connecter", register: "Retour à l’inscription",
  },
  ht: {
    title: "Konfime adrès imèl mwen", intro: "Peze bouton an pou konfime adrès ou epi aktive espas donatè ou.",
    confirm: "Konfime adrès mwen", pending: "Ap verifye…", success: "Adrès imèl ou verifye. Kounye a ou ka konekte.",
    expired: "Lyen sa a ekspire. Mande yon lòt imèl konfimasyon depi paj enskripsyon an.",
    invalid: "Lyen sa a pa valab oswa yo deja itilize li.", limited: "Twòp tantativ verifikasyon. Tanpri tann anvan ou eseye ankò.", error: "Verifikasyon an pa disponib. Eseye ankò pita.",
    login: "Konekte", register: "Retounen nan enskripsyon",
  },
  en: {
    title: "Verify my email address", intro: "Press the button to verify your address and activate your donor account.",
    confirm: "Verify my email", pending: "Verifying…", success: "Your email address is verified. You can now sign in.",
    expired: "This link has expired. Request a new verification email from the registration page.",
    invalid: "This link is invalid or has already been used.", limited: "Too many verification attempts. Please wait before trying again.", error: "Verification is unavailable. Please try again later.",
    login: "Sign in", register: "Back to registration",
  },
} as const;

export default function VerifyEmailClient({ token, initialStatus, lang }: {
  token: string; initialStatus: string; lang: "fr" | "ht" | "en";
}) {
  const t = copy[lang];
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState(false);

  async function verify() {
    setPending(true);
    try {
      const response = await fetch("/api/public/verify-email", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      });
      const result = await response.json();
      setStatus(response.ok ? "success" : result.error === "TOKEN_EXPIRED" ? "expired" : result.error === "RATE_LIMITED" ? "limited" : result.error === "VERIFICATION_UNAVAILABLE" ? "error" : "invalid");
    } catch {
      setStatus("error");
    } finally {
      setPending(false);
    }
  }

  const message = status === "success" ? t.success : status === "expired" ? t.expired : status === "error" ? t.error : status === "limited" ? t.limited : t.invalid;
  return (
    <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "10vh 20px" }}>
      <section style={{ maxWidth: 520, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 30 }}>
        <a href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 28 }} />
        <h1 style={{ color: "#173b59", fontSize: 28 }}>{status === "success" ? t.success : t.title}</h1>
        <p style={{ color: "#65736b", lineHeight: 1.7 }}>{status === "success" || status === "expired" || status === "invalid" || status === "error" || status === "limited" ? message : t.intro}</p>
        {!status && token ? <button type="button" onClick={verify} disabled={pending} style={{ marginTop: 12, padding: 13, border: 0, borderRadius: 7, background: "#176b4b", color: "white", fontWeight: 700 }}>{pending ? t.pending : t.confirm}</button> : null}
        <p style={{ marginTop: 22 }}>
          <Link href={status === "success" ? "/connexion" : "/inscription"} style={{ color: "#176b4b", fontWeight: 700 }}>{status === "success" ? t.login : t.register}</Link>
        </p>
      </section>
    </main>
  );
}
