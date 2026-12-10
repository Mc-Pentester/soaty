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
  | "recurring-donations:read"
  | "recurring-donations:manage"
  | "expenses:create"
  | "expenses:read"
  | "expenses:manage"
  | "treasury:read"
  | "reports:read"
  | "audit:read";

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  ADMIN: [
    "users:manage", "campaigns:manage", "campaigns:read", "campaigns:submit",
    "campaigns:approve", "campaigns:publish", "campaigns:suspend", "campaigns:archive", "campaigns:feature",
    "donors:create", "donors:read", "donors:manage",
    "donations:create", "donations:read", "donations:validate", "donation-intents:read", "donation-intents:manage",
    "recurring-donations:read", "recurring-donations:manage",
    "expenses:create", "expenses:read", "expenses:manage",
    "treasury:read", "reports:read", "audit:read",
  ],
  TREASURER: [
    "campaigns:read", "campaigns:approve", "campaigns:suspend", "campaigns:archive",
    "donors:read", "donations:read", "donations:validate", "donation-intents:read", "donation-intents:manage",
    "recurring-donations:read", "recurring-donations:manage",
    "expenses:create", "expenses:read", "expenses:manage",
    "treasury:read", "reports:read", "audit:read",
  ],
  COLLECTOR: ["campaigns:read", "donors:create", "donors:read", "donations:create", "donations:read"],
  MEMBER: [],
  PROJECT_MANAGER: ["campaigns:manage", "campaigns:read", "campaigns:submit", "donations:read", "recurring-donations:read", "expenses:create", "expenses:read", "reports:read"],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
