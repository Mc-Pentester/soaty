"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";

type Admin = { id: string; email: string; name: string; role: "ADMIN"; active: boolean; createdAt: string };
const fieldStyle = { width: "100%", padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", boxSizing: "border-box" as const };

export default function SuperadminPage() {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadAdmins = useCallback(async () => {
    const response = await fetch("/api/platform/admins", { cache: "no-store" });
    if (!response.ok) throw new Error("Impossible de charger les administrateurs.");
    const data = await response.json() as { admins: Admin[] };
    setAdmins(data.admins);
  }, []);

  useEffect(() => {
    let active = true;
    void loadAdmins().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Erreur inattendue.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadAdmins]);

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/platform/admins", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error === "EMAIL_ALREADY_EXISTS" ? "Cette adresse courriel existe déjà." : "Création impossible. Vérifiez les informations.");
      setName(""); setEmail(""); setPassword("");
      setMessage("Administrateur opérationnel créé.");
      await loadAdmins();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Erreur inattendue."); }
    finally { setBusy(false); }
  }

  async function toggleAdmin(admin: Admin) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/platform/admins", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: admin.id, active: !admin.active }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error === "LAST_ACTIVE_ADMIN" ? "Impossible de désactiver le dernier administrateur actif." : "Modification impossible.");
      setMessage("État du compte mis à jour.");
      await loadAdmins();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Erreur inattendue."); }
    finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 20px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><p style={{ color: "var(--muted)", margin: 0 }}>Contrôle réservé au niveau plateforme</p><h1 style={{ fontSize: 34, margin: "8px 0" }}>Superadministration</h1><p style={{ color: "var(--muted)", marginTop: 0 }}>Gérez les administrateurs opérationnels de SOATY.</p></div>
      <button type="button" onClick={() => void signOut({ callbackUrl: "/connexion" })} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", cursor: "pointer" }}>Déconnexion</button>
    </header>
    {message ? <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p> : null}
    {error ? <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p> : null}
    <section style={{ marginTop: 24, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Créer un administrateur opérationnel</h2>
      <form onSubmit={createAdmin} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>Nom complet<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 6 }}>Courriel<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 6 }}>Mot de passe initial<input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} /></label>
        <button type="submit" disabled={busy} style={{ padding: 12, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>{busy ? "Traitement…" : "Créer le compte ADMIN"}</button>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 12, marginBottom: 0 }}>Le mot de passe doit contenir au moins 14 caractères. Il ne sera jamais affiché après l'enregistrement.</p>
    </section>
    <section style={{ marginTop: 28 }}>
      <h2>Administrateurs opérationnels ({admins.length})</h2>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 650, textAlign: "left" }}>
          <thead><tr>{["Administrateur", "État", "Créé le", "Action"].map((label) => <th key={label} style={{ padding: 14, borderBottom: "1px solid #e2eae4" }}>{label}</th>)}</tr></thead>
          <tbody>{admins.map((admin) => <tr key={admin.id}>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><strong>{admin.name}</strong><br /><span style={{ color: "var(--muted)", fontSize: 13 }}>{admin.email}</span></td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>{admin.active ? "Actif" : "Désactivé"}</td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>{new Date(admin.createdAt).toLocaleDateString("fr-HT")}</td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><button type="button" disabled={busy} onClick={() => void toggleAdmin(admin)} style={{ padding: "8px 10px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", cursor: busy ? "wait" : "pointer" }}>{admin.active ? "Désactiver" : "Réactiver"}</button></td>
          </tr>)}{loading ? <tr><td colSpan={4} style={{ padding: 18 }}>Chargement…</td></tr> : null}{!loading && admins.length === 0 ? <tr><td colSpan={4} style={{ padding: 18 }}>Aucun administrateur opérationnel.</td></tr> : null}</tbody>
        </table>
      </div>
    </section>
  </main>;
}
