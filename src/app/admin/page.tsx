import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";

const STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.TREASURER,
  UserRole.COLLECTOR,
  UserRole.PROJECT_MANAGER,
] as const;

export default async function AdminPage() {
  try {
    const user = await requireRole(STAFF_ROLES);
    const canManageUsers = hasPermission(user.role, "users:manage");
    const canManageDonors = hasPermission(user.role, "donors:manage");
    const canCreateDonors = hasPermission(user.role, "donors:create");
    const canReadDonors = hasPermission(user.role, "donors:read");
    const canManageCampaigns = hasPermission(user.role, "campaigns:manage");
    const canReadDonations = hasPermission(user.role, "donations:read");
    const canReadReports = hasPermission(user.role, "reports:read");
    const canReadDonationIntents = hasPermission(user.role, "donation-intents:read");
    const canReadRecurringDonations = hasPermission(user.role, "recurring-donations:read");

    return (
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "48px 24px" }}>
        <a href="/" style={{ fontWeight: 800, fontSize: 22, textDecoration: "none" }}>SOATY</a>
        <h1 style={{ fontSize: 36, marginBottom: 8 }}>Espace administration</h1>
        <p style={{ color: "var(--muted)" }}>Bienvenue, {user.name}. Accédez aux outils autorisés pour votre rôle.</p>
        {canManageCampaigns && <section style={{ marginTop: 28, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Campagnes de collecte</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Créez les campagnes, fixez les objectifs en HTG ou USD et gérez leur publication.</p>
          <a href="/admin/campagnes" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les campagnes</a>
        </section>}
        {(canCreateDonors || canManageDonors || canReadDonors) && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Donateurs</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>{canManageDonors ? "Consultez, recherchez et modifiez les fiches des donateurs. Chaque modification est auditée." : canCreateDonors ? "Consultez les fiches et ajoutez les donateurs rencontrés lors des collectes." : "Consultez et recherchez les fiches des donateurs."}</p>
          <a href="/admin/donateurs" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>{canManageDonors ? "Gérer les donateurs" : canCreateDonors ? "Consulter et ajouter des donateurs" : "Consulter les donateurs"}</a>
        </section>}
        {hasPermission(user.role, "beneficiaries:read") && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}><h2 style={{ marginTop: 0 }}>Bénéficiaires et familles</h2><p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Dossiers pseudonymisés, consentement du responsable légal et suivi protégé des bénéficiaires.</p><a href="/admin/beneficiaires">Gérer les bénéficiaires</a></section>}
        {hasPermission(user.role, "programs:read") && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}><h2 style={{ marginTop: 0 }}>Programmes humanitaires</h2><p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Programmes scolaires, alimentaires et sanitaires, inscriptions, aides et résultats.</p><a href="/admin/programmes-humanitaires">Gérer les programmes</a></section>}
        {canReadDonationIntents && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Demandes de contribution</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Suivez les intentions envoyées depuis le portail public. Une demande n’est pas un paiement encaissé.</p>
          <a href="/admin/intentions" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Suivre les demandes</a>
        </section>}
        {canReadRecurringDonations && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Engagements récurrents et parrainages</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Suivez les engagements périodiques, les programmes parrainés et les demandes de pause ou d’annulation. Un engagement n’est pas un paiement encaissé.</p>
          <a href="/admin/engagements-recurrents" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les engagements</a>
        </section>}
        {canReadDonations && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Registre des dons</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Enregistrez les dons, consultez les reçus et suivez leur validation par la trésorerie.</p>
          <a href="/admin/dons" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Gérer les dons</a>
        </section>}
        {canReadReports && <section style={{ marginTop: 18, padding: 24, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
          <h2 style={{ marginTop: 0 }}>Rapports financiers</h2>
          <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>Consultez les dons validés, les dépenses enregistrées et les soldes séparés en HTG et USD. Les dons en attente sont exclus des recettes.</p>
          <a href="/admin/rapports" style={{ display: "inline-block", padding: "12px 18px", background: "var(--brand)", color: "white", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Consulter les rapports</a>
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
