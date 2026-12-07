"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Role = "ADMIN" | "TREASURER" | "COLLECTOR" | "PROJECT_MANAGER";
type User = {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
};

const roles: { value: Role; label: string }[] = [
  { value: "ADMIN", label: "Administrateur" },
  { value: "TREASURER", label: "Trésorier" },
  { value: "COLLECTOR", label: "Collecteur" },
  { value: "PROJECT_MANAGER", label: "Responsable de projet" },
];

const fieldStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #cbd5ce",
  borderRadius: 8,
  font: "inherit",
  boxSizing: "border-box" as const,
};

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("COLLECTOR");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
    const response = await fetch("/api/internal/users", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 403 ? "Accès réservé aux administrateurs." : "Impossible de charger les utilisateurs.");
    const data = (await response.json()) as { users: User[] };
    setUsers(data.users);
  }, []);

  useEffect(() => {
    void loadUsers().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Erreur inattendue."));
  }, [loadUsers]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/internal/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, role, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error === "EMAIL_ALREADY_EXISTS" ? "Cette adresse courriel est déjà utilisée." : "Création impossible. Vérifiez les champs et réessayez.");
      setName("");
      setEmail("");
      setPassword("");
      setRole("COLLECTOR");
      setMessage("Compte créé. Transmettez les identifiants au membre par un canal sécurisé.");
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur inattendue.");
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(user: User, changes: Partial<Pick<User, "role" | "active">>) {
    setError("");
    setMessage("");
    const response = await fetch("/api/internal/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, ...changes }),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setError(data.error === "LAST_ACTIVE_ADMIN" ? "Impossible de désactiver ou rétrograder le dernier administrateur actif." : "Modification refusée.");
      return;
    }
    await loadUsers();
    setMessage("Modifications enregistrées.");
  }

  return (
    <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 72px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>← Espace administration</a>
          <h1 style={{ fontSize: 34, margin: "12px 0 4px" }}>Gestion des utilisateurs</h1>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>Créez les accès de l’équipe et gérez leurs rôles.</p>
        </div>
        <a href="/connexion" style={{ color: "var(--brand)" }}>Déconnexion</a>
      </header>

      {message ? <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p> : null}
      {error ? <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p> : null}

      <section style={{ marginTop: 28, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>Ajouter un membre</h2>
        <form onSubmit={createUser} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, alignItems: "end" }}>
          <label style={{ display: "grid", gap: 6 }}>Nom complet
            <input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>Courriel
            <input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>Rôle
            <select value={role} onChange={(event) => setRole(event.target.value as Role)} style={fieldStyle}>
              {roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>Mot de passe initial
            <input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} />
          </label>
          <button type="submit" disabled={busy} style={{ padding: 12, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>
            {busy ? "Création…" : "Créer le compte"}
          </button>
        </form>
        <p style={{ color: "var(--muted)", fontSize: 12, marginBottom: 0 }}>Le mot de passe doit contenir au moins 14 caractères. Ne le transmettez jamais dans un canal public.</p>
      </section>

      <section style={{ marginTop: 30 }}>
        <h2>Membres ({users.length})</h2>
        <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 700, textAlign: "left" }}>
            <thead><tr>{["Membre", "Rôle", "État", "Action"].map((label) => <th key={label} style={{ padding: 14, borderBottom: "1px solid #e2eae4" }}>{label}</th>)}</tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><strong>{user.name}</strong><br /><span style={{ color: "var(--muted)", fontSize: 13 }}>{user.email}</span></td>
                  <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>
                    <select aria-label={"Rôle de " + user.name} value={user.role} onChange={(event) => void updateUser(user, { role: event.target.value as Role })} style={fieldStyle}>
                      {roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>{user.active ? "Actif" : "Désactivé"}</td>
                  <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>
                    <button type="button" onClick={() => void updateUser(user, { active: !user.active })} style={{ padding: "8px 10px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", cursor: "pointer" }}>
                      {user.active ? "Désactiver" : "Réactiver"}
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 ? <tr><td colSpan={4} style={{ padding: 18, color: "var(--muted)" }}>Aucun utilisateur à afficher.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
