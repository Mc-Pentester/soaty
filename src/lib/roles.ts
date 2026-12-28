import type { UserRole } from "@prisma/client";

export const STAFF_ROLES = [
  "TREASURER", "COLLECTOR", "PROJECT_MANAGER", "PROGRAM_MANAGER",
  "EXPENSE_MANAGER", "FINANCE_APPROVER", "ACCOUNTANT", "BENEFICIARY_MANAGER",
  "IMPACT_OFFICER", "COMMUNICATIONS_MANAGER", "VOLUNTEER_COORDINATOR", "AUDITOR",
] as const satisfies readonly UserRole[];

export const ROLE_CATALOG: readonly {
  value: (typeof STAFF_ROLES)[number];
  label: string;
  description: string;
}[] = [
  { value: "TREASURER", label: "Trésorier", description: "Gère les comptes, encaissements, décaissements et rapprochements de trésorerie." },
  { value: "COLLECTOR", label: "Collecteur", description: "Enregistre les dons et les activités de collecte sur le terrain." },
  { value: "PROJECT_MANAGER", label: "Responsable de projet", description: "Pilote les campagnes et projets, leurs budgets, dépenses et résultats." },
  { value: "PROGRAM_MANAGER", label: "Responsable de programme", description: "Gère les programmes humanitaires, les bénéficiaires et les activités." },
  { value: "EXPENSE_MANAGER", label: "Responsable des dépenses", description: "Prépare les dépenses, justificatifs et demandes d'approbation sans pouvoir les approuver." },
  { value: "FINANCE_APPROVER", label: "Approbateur financier", description: "Examine et approuve ou rejette les dépenses sans effectuer les paiements." },
  { value: "ACCOUNTANT", label: "Comptable", description: "Consulte les écritures, rapports et soldes pour le suivi comptable." },
  { value: "BENEFICIARY_MANAGER", label: "Responsable des bénéficiaires", description: "Gère les dossiers des familles, bénéficiaires et inscriptions aux programmes." },
  { value: "IMPACT_OFFICER", label: "Chargé du suivi-évaluation", description: "Suit les indicateurs, distributions et évaluations d'impact." },
  { value: "COMMUNICATIONS_MANAGER", label: "Responsable communication", description: "Prépare les campagnes et contenus publics sans accès aux finances ni aux données privées des donateurs." },
  { value: "VOLUNTEER_COORDINATOR", label: "Coordonnateur des bénévoles", description: "Consulte les campagnes, programmes et activités d'assistance pour coordonner les interventions." },
  { value: "AUDITOR", label: "Auditeur", description: "Dispose d'un accès en lecture seule aux rapports, pièces financières et journaux d'audit." },
];

/** Roles allowed into the operational workspace; platform operators and public members stay separate. */
export const ADMIN_ACCESS_ROLES = ["ADMIN", ...STAFF_ROLES] as const satisfies readonly UserRole[];

export function isStaffRole(role: UserRole): role is (typeof STAFF_ROLES)[number] {
  return (STAFF_ROLES as readonly UserRole[]).includes(role);
}
