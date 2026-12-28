"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Invitation = { id: string; email: string; expiresAt: string; acceptedAt: string | null; revokedAt: string | null; createdAt: string; invitedBy: { name: string } };

export default function PartnerInvitationManager() {
  const [email, setEmail] = useState("");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch("/api/internal/partner-invitations", { cache: "no-store" });
    if (!response.ok) throw new Error("Chargement des invitations impossible.");
    const data = await response.json(); setInvitations(data.invitations ?? []);
  }
  const refreshInvitations = useCallback(refresh, []);
  useEffect(() => { void refreshInvitations().catch(() => setMessage("Impossible de charger les invitations.")); }, [refreshInvitations]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/internal/partner-invitations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error === "EMAIL_SERVICE_UNAVAILABLE" ? "Le service d’envoi d’e-mails n’est pas configuré." : data.error === "INVITATION_EMAIL_FAILED" ? "L’e-mail n’a pas pu être envoyé. Aucune invitation active n’a été conservée." : "Impossible de créer cette invitation.");
      setEmail(""); setMessage("Invitation envoyée à " + email + "."); await refreshInvitations();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Erreur."); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    setMessage("");
    const response = await fetch("/api/internal/partner-invitations/" + encodeURIComponent(id), { method: "DELETE" });
    if (!response.ok) { setMessage("Impossible de révoquer cette invitation."); return; }
    await refresh();
  }

  return <section style={{ border: "1px solid #dce7df", borderRadius: 14, padding: 20, margin: "24px auto", maxWidth: 1120 }}>
    <h2 style={{ fontSize: 20, marginTop: 0 }}>Inviter un partenaire</h2>
    <p style={{ color: "#65736b", fontSize: 13, lineHeight: 1.6 }}>L’administrateur envoie un lien personnel valable 7 jours. Le partenaire choisit son nom et son mot de passe. Aucun compte partenaire ne peut être créé sans invitation valide.</p>
    <form onSubmit={invite} style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      <input type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Adresse e-mail du partenaire" style={{ flex: "1 1 260px", border: "1px solid #cbd8ce", borderRadius: 7, padding: 11 }} />
      <button disabled={busy} style={{ background: "#176b4b", color: "white", border: 0, borderRadius: 7, padding: "11px 18px", fontWeight: 800 }}>{busy ? "Envoi…" : "Envoyer l’invitation"}</button>
    </form>
    {message && <p role="status" style={{ fontSize: 13, color: message.startsWith("Invitation envoyée") ? "#176b4b" : "#b42318" }}>{message}</p>}
    <h3 style={{ fontSize: 16, marginTop: 24 }}>Invitations récentes</h3>
    {invitations.length === 0 ? <p style={{ color: "#65736b", fontSize: 13 }}>Aucune invitation pour le moment.</p> : <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead><tr><th style={th}>Adresse e-mail</th><th style={th}>Statut</th><th style={th}>Expiration</th><th style={th}>Action</th></tr></thead>
        <tbody>{invitations.map((item) => {
          const status = item.acceptedAt ? "Acceptée" : item.revokedAt ? "Révoquée" : new Date(item.expiresAt) <= new Date() ? "Expirée" : "En attente";
          return <tr key={item.id}><td style={td}>{item.email}</td><td style={td}>{status}</td><td style={td}>{new Date(item.expiresAt).toLocaleDateString("fr-FR")}</td><td style={td}>{status === "En attente" ? <button type="button" onClick={() => void revoke(item.id)} style={{ color: "#b42318", border: 0, background: "transparent", cursor: "pointer" }}>Révoquer</button> : "—"}</td></tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}
const th: React.CSSProperties = { textAlign: "left", borderBottom: "1px solid #dce7df", padding: 10, whiteSpace: "nowrap" };
const td: React.CSSProperties = { borderBottom: "1px solid #edf1ed", padding: 10 };
