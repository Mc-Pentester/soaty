import type { UserRole } from "@prisma/client";

export type Permission =
  | "users:manage"
  | "campaigns:manage"
  | "campaigns:read"
  | "campaigns:submit"
  | "campaigns:approve"
  | "campaigns:publish"
  | "campaigns:suspend"
  | "campaigns:archive"
  | "campaigns:feature"
  | "donors:create"
  | "donors:read"
  | "donors:manage"
  | "donations:create"
  | "donations:read"
  | "donations:validate"
  | "donation-intents:read"
  | "donation-intents:manage"
  | "refund-cases:read"
  | "refund-cases:manage"
  | "recurring-donations:read"
  | "recurring-donations:manage"
  | "sponsorships:read"
  | "sponsorships:manage"
  | "expenses:create"
  | "expenses:read"
  | "expenses:manage"
  | "expenses:approve"
  | "budgets:read"
  | "budgets:create"
  | "treasury:read"
  | "treasury:manage"
  | "reports:read"
  | "audit:read"
  | "beneficiaries:read"
  | "beneficiaries:manage"
  | "programs:read"
  | "programs:manage"
  | "assistance:read"
  | "assistance:manage"
  | "impact:read"
  | "impact:manage"
  | "partners:manage"
  | "partner-documents:manage";

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  // Platform operators use dedicated routes, never ordinary operational permissions.
  SUPERADMIN: [],
  ADMIN: [
    "users:manage", "campaigns:manage", "campaigns:read", "campaigns:submit",
    "campaigns:approve", "campaigns:publish", "campaigns:suspend", "campaigns:archive", "campaigns:feature",
    "donors:create", "donors:read", "donors:manage",
    "donations:create", "donations:read", "donations:validate", "donation-intents:read", "donation-intents:manage", "refund-cases:read", "refund-cases:manage",
    "recurring-donations:read", "recurring-donations:manage", "sponsorships:read", "sponsorships:manage",
    "expenses:create", "expenses:read", "expenses:manage", "expenses:approve", "budgets:read", "budgets:create",
    "treasury:read", "treasury:manage", "reports:read", "audit:read",
    "beneficiaries:read", "beneficiaries:manage", "programs:read", "programs:manage",
    "assistance:read", "assistance:manage", "impact:read", "impact:manage", "partner-documents:manage",
  ],
  TREASURER: [
    "campaigns:read", "campaigns:approve", "campaigns:suspend", "campaigns:archive",
    "donors:read", "donations:read", "donations:validate", "donation-intents:read", "donation-intents:manage", "refund-cases:read", "refund-cases:manage",
    "recurring-donations:read", "recurring-donations:manage",
    "expenses:read", "budgets:read", "budgets:create",
    "treasury:read", "treasury:manage", "reports:read", "audit:read",
    "programs:read", "assistance:read",
  ],
  COLLECTOR: ["campaigns:read", "donors:create", "donors:read", "donations:create", "donations:read", "beneficiaries:read", "beneficiaries:manage", "programs:read", "assistance:read", "assistance:manage"],
  MEMBER: [],
  PARTNER: [],
  PROJECT_MANAGER: ["campaigns:manage", "campaigns:read", "campaigns:submit", "donations:read", "recurring-donations:read", "expenses:create", "expenses:read", "budgets:read", "budgets:create", "reports:read",
    "beneficiaries:read", "beneficiaries:manage", "programs:read", "programs:manage",
    "assistance:read", "assistance:manage", "impact:read", "impact:manage", "partner-documents:manage"],
  PROGRAM_MANAGER: [
    "campaigns:read", "donations:read", "expenses:create", "expenses:read", "budgets:read", "budgets:create", "reports:read",
    "beneficiaries:read", "beneficiaries:manage", "programs:read", "programs:manage",
    "assistance:read", "assistance:manage", "impact:read", "impact:manage", "partner-documents:manage",
  ],
  EXPENSE_MANAGER: ["campaigns:read", "expenses:create", "expenses:read", "expenses:manage", "budgets:read", "programs:read"],
  FINANCE_APPROVER: ["expenses:read", "expenses:approve", "budgets:read", "reports:read", "audit:read"],
  ACCOUNTANT: ["donations:read", "donation-intents:read", "refund-cases:read", "recurring-donations:read", "expenses:read", "budgets:read", "treasury:read", "reports:read", "audit:read"],
  BENEFICIARY_MANAGER: ["beneficiaries:read", "beneficiaries:manage", "programs:read", "assistance:read", "assistance:manage"],
  IMPACT_OFFICER: ["beneficiaries:read", "programs:read", "assistance:read", "impact:read", "impact:manage", "reports:read"],
  COMMUNICATIONS_MANAGER: ["campaigns:read", "campaigns:manage", "campaigns:submit", "campaigns:feature"],
  VOLUNTEER_COORDINATOR: ["campaigns:read", "programs:read", "beneficiaries:read", "assistance:read"],
  AUDITOR: [
    "campaigns:read", "donors:read", "donations:read", "donation-intents:read", "refund-cases:read",
    "recurring-donations:read", "expenses:read", "budgets:read", "treasury:read", "reports:read", "audit:read",
    "beneficiaries:read", "programs:read", "assistance:read", "impact:read",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
