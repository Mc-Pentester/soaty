import { UserRole } from "@prisma/client";
import { hasPermission, type Permission } from "./permissions";

export type AdminModuleGroup = "Pilotage" | "Collecte" | "Finances" | "Programmes" | "Administration";

export type AdminModule = {
  href: string;
  label: string;
  description: string;
  permission: Permission;
  group: AdminModuleGroup;
};

export const ADMIN_MODULES: readonly AdminModule[] = [
  { href: "/admin", label: "Vue d’ensemble", description: "Retrouvez les espaces de travail accessibles à votre rôle.", permission: "campaigns:read", group: "Pilotage" },
  { href: "/admin/campagnes", label: "Campagnes", description: "Préparez les campagnes, leurs objectifs et leur publication.", permission: "campaigns:read", group: "Collecte" },
  { href: "/admin/donateurs", label: "Donateurs", description: "Consultez les fiches et effectuez le suivi autorisé.", permission: "donors:read", group: "Collecte" },
  { href: "/admin/intentions", label: "Demandes de contribution", description: "Suivez les intentions transmises depuis le portail public.", permission: "donation-intents:read", group: "Collecte" },
  { href: "/admin/dons", label: "Registre des dons", description: "Consultez les dons et leur état de validation.", permission: "donations:read", group: "Collecte" },
  { href: "/admin/engagements-recurrents", label: "Engagements récurrents", description: "Suivez les engagements et demandes de modification.", permission: "recurring-donations:read", group: "Collecte" },
  { href: "/admin/parrainages", label: "Parrainages individuels", description: "Associez les engagements aux bénéficiaires existants et suivez les contributions confirmées.", permission: "sponsorships:read", group: "Collecte" },
  { href: "/admin/depenses", label: "Registre des dépenses", description: "Consultez et traitez les dépenses selon vos autorisations.", permission: "expenses:read", group: "Finances" },
  { href: "/admin/approbation-depenses", label: "Approbation des dépenses", description: "Examinez les dépenses soumises à votre approbation.", permission: "expenses:approve", group: "Finances" },
  { href: "/admin/budgets", label: "Budgets", description: "Consultez les budgets et les enveloppes de projet.", permission: "budgets:read", group: "Finances" },
  { href: "/admin/tresorerie", label: "Trésorerie", description: "Consultez les soldes et mouvements de trésorerie.", permission: "treasury:read", group: "Finances" },
  { href: "/admin/tresorerie/controles-physiques", label: "Contrôles physiques", description: "Enregistrez les comptages de caisses et traitez les écarts.", permission: "treasury:read", group: "Finances" },
  { href: "/admin/tresorerie/affectations", label: "Affectations et paiements", description: "Gérez les affectations et paiements autorisés.", permission: "treasury:manage", group: "Finances" },
  { href: "/admin/tresorerie/rapprochement-bancaire", label: "Rapprochement bancaire", description: "Suivez les relevés et rapprochements bancaires.", permission: "treasury:read", group: "Finances" },
  { href: "/admin/rapprochement", label: "Rapprochement Tranzak", description: "Vérifiez les transactions du prestataire de paiement.", permission: "treasury:read", group: "Finances" },
  { href: "/admin/remboursements", label: "Suivi des remboursements", description: "Traitez et documentez les remboursements manuels des paiements en doublon.", permission: "refund-cases:read", group: "Finances" },
  { href: "/admin/rapports", label: "Rapports", description: "Consultez les rapports disponibles pour votre rôle.", permission: "reports:read", group: "Finances" },
  { href: "/admin/beneficiaires", label: "Bénéficiaires", description: "Consultez les dossiers et informations autorisés.", permission: "beneficiaries:read", group: "Programmes" },
  { href: "/admin/programmes-humanitaires", label: "Programmes humanitaires", description: "Suivez les programmes et leurs activités.", permission: "programs:read", group: "Programmes" },
  { href: "/admin/aides", label: "Aides distribuées", description: "Consultez le suivi des aides apportées.", permission: "assistance:read", group: "Programmes" },
  { href: "/admin/impact", label: "Impact", description: "Consultez les indicateurs et résultats des actions.", permission: "impact:read", group: "Programmes" },
  { href: "/admin/utilisateurs", label: "Équipe et autorisations", description: "Gérez les comptes et rôles de l’équipe.", permission: "users:manage", group: "Administration" },
  { href: "/admin/espace-partenaire", label: "Espace partenaire", description: "Publiez les documents de projet et rapports publics accessibles aux partenaires invités.", permission: "partner-documents:manage", group: "Administration" },
];

const GROUP_ORDER: readonly AdminModuleGroup[] = ["Pilotage", "Collecte", "Finances", "Programmes", "Administration"];

export function getAdminModulesForRole(role: UserRole): AdminModule[] {
  return ADMIN_MODULES.filter((module) => hasPermission(role, module.permission));
}

export function getAdminDashboardSections(role: UserRole) {
  const visible = getAdminModulesForRole(role);
  return GROUP_ORDER.map((group) => ({
    group,
    modules: visible.filter((module) => module.group === group && module.href !== "/admin"),
  })).filter((section) => section.modules.length > 0);
}
