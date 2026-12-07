import type { UserRole } from "@prisma/client";

export type Permission =
  | "users:manage"
  | "campaigns:manage"
  | "donations:create"
  | "donations:read"
  | "donations:validate"
  | "expenses:create"
  | "expenses:read"
  | "expenses:manage"
  | "treasury:read"
  | "reports:read"
  | "audit:read";

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  ADMIN: [
    "users:manage",
    "campaigns:manage",
    "donations:create",
    "donations:read",
    "donations:validate",
    "expenses:create",
    "expenses:read",
    "expenses:manage",
    "treasury:read",
    "reports:read",
    "audit:read",
  ],
  TREASURER: [
    "donations:read",
    "donations:validate",
    "expenses:create",
    "expenses:read",
    "expenses:manage",
    "treasury:read",
    "reports:read",
    "audit:read",
  ],
  COLLECTOR: ["donations:create", "donations:read"],
  PROJECT_MANAGER: ["campaigns:manage", "donations:read", "expenses:create", "expenses:read", "reports:read"],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
