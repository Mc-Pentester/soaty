import type { UserRole } from "@prisma/client";
export const STAFF_ROLES = [
  "TREASURER","COLLECTOR","PROJECT_MANAGER","PROGRAM_MANAGER","EXPENSE_MANAGER","FINANCE_APPROVER","ACCOUNTANT","BENEFICIARY_MANAGER","IMPACT_OFFICER","COMMUNICATIONS_MANAGER","VOLUNTEER_COORDINATOR","AUDITOR",
] as const satisfies readonly UserRole[];
export const ROLE_CATALOG: readonly { value: (typeof STAFF_ROLES)[number]; label: string; description: string }[] = [
  { value:"TREASURER",label:"Trésorier",description:"Gère la trésorerie." },
  { value:"COLLECTOR",label:"Collecteur",description:"Enregistre les dons." },
  { value:"PROJECT_MANAGER",label:"Responsable de projet",description:"Pilote les projets et leurs résultats." },
  { value:"PROGRAM_MANAGER",label:"Responsable de programme",description:"Gère les programmes et les activités." },
  { value:"EXPENSE_MANAGER",label:"Responsable des dépenses",description:"Prépare les dépenses." },
  { value:"FINANCE_APPROVER",label:"Approbateur financier",description:"Approuve les dépenses." },
  { value:"ACCOUNTANT",label:"Comptable",description:"Suit les écritures." },
  { value:"BENEFICIARY_MANAGER",label:"Responsable des bénéficiaires",description:"Gère les bénéficiaires." },
  { value:"IMPACT_OFFICER",label:"Chargé du suivi-évaluation",description:"Suit les indicateurs d'impact." },
  { value:"COMMUNICATIONS_MANAGER",label:"Responsable communication",description:"Gère les communications." },
  { value:"VOLUNTEER_COORDINATOR",label:"Coordonnateur des bénévoles",description:"Coordonne les bénévoles." },
  { value:"AUDITOR",label:"Auditeur",description:"Consulte les rapports et audits." },
];
export const ADMIN_ACCESS_ROLES = ["ADMIN",...STAFF_ROLES] as const satisfies readonly UserRole[];
export function isStaffRole(role: UserRole): role is (typeof STAFF_ROLES)[number] {
  return (STAFF_ROLES as readonly UserRole[]).includes(role);
}
