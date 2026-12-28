"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function PartnerRegistrationForm({ token }: { token: string }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (password !== confirmation) { setError("Les mots de passe ne correspondent pas."); return; }
    if (!token) { setError("Ce lien d’invitation est invalide."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/public/partner-register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, name, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error === "INVITATION_INVALID_OR_EXPIRED" ? "Cette invitation est invalide, expirée ou déjà utilisée. Demandez une nouvelle invitation à SOATY." : data.error === "ACCOUNT_ALREADY_EXISTS" ? "Un compte existe déjà pour cette invitation. Connectez-vous." : "La création du compte a échoué.");
      setCreated(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur d’inscription."); }
    finally { setBusy(false); }
  }

  return <main style={{ minHeight: "100vh", background: "#f5f7f2", padding: "8vh 20px" }}>
    <section style={{ maxWidth: 480, margin: "0 auto", background: "white", border: "1px solid #e2e8e1", borderRadius: 14, padding: 28, boxShadow: "0 18px 55px #1b382012" }}>
      <Link href="/" aria-label="SOATY accueil" style={{ display: "block", width: 190, height: 58, background: "url(/brand/soaty-logo.svg) center / contain no-repeat", marginBottom: 24 }} />
      {created ? <div role="status"><h1 style={{ color: "#176b4b", fontSize: 26 }}>Votre compte partenaire est créé.</h1><p style={{ color: "#65736b", lineHeight: 1.7 }}>Connectez-vous avec votre adresse e-mail et le mot de passe choisi pour accéder à l’espace partenaire.</p><Link href="/connexion?callbackUrl=%2Fespace-partenaire" style={{ color: "#176b4b", fontWeight: 800 }}>Se connecter</Link></div> :
        <><h1 style={{ color: "#173b59", fontSize: 27 }}>Créer mon compte partenaire</h1><p style={{ color: "#65736b", lineHeight: 1.6, fontSize: 13 }}>Cette inscription est réservée aux personnes invitées par l’administrateur de SOATY.</p>
          <form onSubmit={submit} style={{ display: "grid", gap: 14, marginTop: 24 }}>
            <label style={label}>Nom complet<input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} style={field} /></label>
            <label style={label}>Mot de passe (14 caractères minimum)<input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={field} /></label>
            <label style={label}>Confirmer le mot de passe<input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} style={field} /></label>
            {error && <p role="alert" style={{ color: "#b42318", fontSize: 13 }}>{error}</p>}
            <button disabled={busy || !token} style={button}>{busy ? "Création…" : "Créer mon compte partenaire"}</button>
          </form>
        </>}
    </section>
  </main>;
}
const label: React.CSSProperties = { display: "grid", gap: 6, fontSize: 12, fontWeight: 700, color: "#173b59" };
const field: React.CSSProperties = { width: "100%", border: "1px solid #cbd8ce", borderRadius: 7, padding: 11, background: "#fff", color: "#173b59" };
const button: React.CSSProperties = { background: "#176b4b", color: "#fff", border: 0, borderRadius: 7, padding: 14, fontWeight: 800, cursor: "pointer" };
