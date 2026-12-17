"use client";

import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { signOut } from "next-auth/react";
import { ROLE_CATALOG, STAFF_ROLES } from "@/lib/roles";

type Role = (typeof STAFF_ROLES)[number];
type User = { id: string; email: string; name: string; role: Role; active: boolean; createdAt: string };
type UsersResponse = { users: User[]; page: number; pageSize: number; total: number; totalPages: number };
const roles = ROLE_CATALOG;
const fieldStyle = { width: "100%", padding: "10px 12px", border: "1px solid #cbd5ce", borderRadius: 8, font: "inherit", boxSizing: "border-box" as const };

function responseError(status: number, code?: string) {
  if (status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (status === 403) return "Accès réservé aux administrateurs.";
  if (code === "LAST_ACTIVE_ADMIN") return "Impossible de désactiver ou rétrograder le dernier administrateur actif.";
  if (code === "SELF_ROLE_CHANGE") return "Vous ne pouvez pas modifier votre propre rôle ou désactiver votre compte.";
  if (code === "EMAIL_ALREADY_EXISTS") return "Cette adresse courriel est déjà utilisée.";
  return "La demande n’a pas abouti. Réessayez.";
}

export default function UsersPage() {
  const searchParams = useSearchParams();
  const lang = resolveUiLanguage(searchParams.get("lang"));
  const t = (value: string) => adminFormText(lang, value);

  const [users, setUsers] = useState<User[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("COLLECTOR");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadUsers = useCallback(async (targetPage: number) => {
    const response = await fetch(`/api/internal/users?page=${targetPage}`, { cache: "no-store" });
    if (!response.ok) {
      let code: string | undefined;
      try { code = ((await response.json()) as { error?: string }).error; } catch { /* non-JSON error response */ }
      throw new Error(responseError(response.status, code));
    }
    const data = (await response.json()) as UsersResponse;
    setUsers(data.users);
    setPage(data.page);
    setTotal(data.total);
    setTotalPages(data.totalPages);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void loadUsers(page)
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Erreur inattendue lors du chargement.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadUsers, page]);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, role, password }) });
      let data: { error?: string } = {};
      try { data = (await response.json()) as { error?: string }; } catch { /* handled by status below */ }
      if (!response.ok) throw new Error(responseError(response.status, data.error));
      setName(""); setEmail(""); setPassword(""); setRole("COLLECTOR");
      setMessage(t("Compte créé. Transmettez les identifiants au membre par un canal sécurisé."));
      setPage(1);
      await loadUsers(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur réseau : impossible de créer le compte.");
    } finally { setBusy(false); }
  }

  async function updateUser(user: User, changes: Partial<Pick<User, "role" | "active">>) {
    setUpdatingUserId(user.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/internal/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id, ...changes }) });
      let data: { error?: string } = {};
      try { data = (await response.json()) as { error?: string }; } catch { /* handled by status below */ }
      if (!response.ok) throw new Error(responseError(response.status, data.error));
      await loadUsers(page);
      setMessage(t("Modifications enregistrées."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erreur réseau : impossible d’enregistrer la modification.");
    } finally { setUpdatingUserId(null); }
  }

  return <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 24px 72px" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><a href="/admin" style={{ color: "var(--muted)", textDecoration: "none" }}>{t("← Espace administration")}</a>
        <h1 style={{ fontSize: 34, margin: "12px 0 4px" }}>{t("Gestion des utilisateurs")}</h1>
        <p style={{ color: "var(--muted)", marginTop: 0 }}>{t("Créez les accès de l’équipe et gérez leurs rôles.")}</p></div>
      <button type="button" onClick={() => void signOut({ callbackUrl: "/connexion" })} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", color: "var(--brand)", cursor: "pointer" }}>{t("Déconnexion")}</button>
    </header>
    {message ? <p role="status" style={{ padding: 12, background: "#edf7ef", borderRadius: 8 }}>{message}</p> : null}
    {error ? <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9f251d", borderRadius: 8 }}>{error}</p> : null}
    <section style={{ marginTop: 28, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>{t("Ajouter un membre")}</h2>
      <form onSubmit={createUser} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>{t("Nom complet")}<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Courriel")}<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={fieldStyle} /></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Rôle")}<select value={role} onChange={(event) => setRole(event.target.value as Role)} style={fieldStyle}>{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label style={{ display: "grid", gap: 6 }}>{t("Mot de passe initial")}<input required type="password" minLength={14} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} /></label>
        <button type="submit" disabled={busy} style={{ padding: 12, border: 0, borderRadius: 8, background: "var(--brand)", color: "white", fontWeight: 700, cursor: busy ? "wait" : "pointer" }}>{busy ? "Création…" : t("Créer le compte")}</button>
      </form>
      <p style={{ color: "var(--muted)", fontSize: 12, marginBottom: 0 }}>{t("Le mot de passe doit contenir au moins 14 caractères. Ne le transmettez jamais dans un canal public.")}</p>
    </section>
    <section aria-labelledby="role-catalog-title" style={{ marginTop: 28, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
      <h2 id="role-catalog-title" style={{ marginTop: 0 }}>Catalogue des rôles et responsabilités</h2>
      <p style={{ color: "var(--muted)" }}>Tous ces rôles sont disponibles. Vous pouvez les attribuer uniquement lorsque votre organisation en a besoin.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        {ROLE_CATALOG.map((item) => <article key={item.value} style={{ border: "1px solid #e2eae4", borderRadius: 8, padding: 14 }}>
          <strong>{item.label}</strong><p style={{ color: "var(--muted)", fontSize: 13, marginBottom: 0 }}>{item.description}</p>
        </article>)}
      </div>
    </section>
    <section style={{ marginTop: 30 }}><h2>Comptes de l’équipe ({total})</h2>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 700, textAlign: "left" }}>
          <thead><tr>{[t("Membre"), t("Rôle"), t("État"), "Action"].map((label) => <th key={label} style={{ padding: 14, borderBottom: "1px solid #e2eae4" }}>{label}</th>)}</tr></thead>
          <tbody>{users.map((user) => <tr key={user.id}>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><strong>{user.name}</strong><br /><span style={{ color: "var(--muted)", fontSize: 13 }}>{user.email}</span></td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><select disabled={updatingUserId !== null} aria-label={"Rôle de " + user.name} value={user.role} onChange={(event) => void updateUser(user, { role: event.target.value as Role })} style={fieldStyle}>{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}>{user.active ? t("Actif") : t("Désactivé")}</td>
            <td style={{ padding: 14, borderBottom: "1px solid #edf1ee" }}><button type="button" disabled={updatingUserId !== null} onClick={() => void updateUser(user, { active: !user.active })} style={{ padding: "8px 10px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white", cursor: updatingUserId !== null ? "wait" : "pointer" }}>{updatingUserId === user.id ? "Enregistrement…" : user.active ? t("Désactiver") : t("Réactiver")}</button></td>
          </tr>)}{loading ? <tr><td colSpan={4} style={{ padding: 18, color: "var(--muted)" }}>{t("Chargement des membres…")}</td></tr> : null}{!loading && users.length === 0 ? <tr><td colSpan={4} style={{ padding: 18, color: "var(--muted)" }}>{t("Aucun utilisateur à afficher.")}</td></tr> : null}</tbody>
        </table>
      </div>
      <nav aria-label="Pagination des utilisateurs" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14 }}>
        <button type="button" disabled={loading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white" }}>{t("Précédent")}</button>
        <span aria-live="polite" style={{ color: "var(--muted)", fontSize: 14 }}>Page {page} sur {totalPages} · {total} compte(s) du personnel</span>
        <button type="button" disabled={loading || page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} style={{ padding: "8px 12px", border: "1px solid #cbd5ce", borderRadius: 7, background: "white" }}>{t("Suivant")}</button>
      </nav>
    </section>
  </main>;
}
