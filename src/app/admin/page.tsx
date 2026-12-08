import { redirect } from "next/navigation";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";

export default async function AdminPage() {
  try {
    const user = await requirePermission("campaigns:manage");
    const canManageUsers = hasPermission(user.role, "users:manage");
    const canManageDonors = hasPermission(user.role, "donors:manage");
    return (
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "48px 24px" }}>
        <a href="/" style={{ fontWeight: 800, fontSize: 22, textDecoration: "none" }}>SOATY</a>
        <h1 style={{ fontSize: 36, marginBottom: 8 }}>Espace administration</h1>
        <p style={{ color: "var(--muted)" }}>Bienvenue, {user.name}. Gérez les campagnes de SOATY.</p>
        <section style={{ marginTop: 28, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Campagnes de collecte</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Créez les campagnes, fixez les objectifs en HTG ou USD et gérez leur publication.</p>
          <a href="/admin/campagnes" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les campagnes</a>
        </section>
        {canManageDonors && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Donateurs</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Consultez, recherchez et mettez à jour les fiches des donateurs. Chaque modification est auditée.</p>
          <a href="/admin/donateurs" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les donateurs</a>
        </section>}
        {canManageUsers && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Équipe et autorisations</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Créez les comptes des trésoriers, collecteurs et responsables de projet. Les changements sont enregistrés dans le journal d’audit.</p>
          <a href="/admin/utilisateurs" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les utilisateurs</a>
        </section>}
      </main>
    );
  } catch (error) {
    if (error instanceof AuthorizationError && error.message === "UNAUTHENTICATED") redirect("/connexion");
    redirect("/");
  }
}
