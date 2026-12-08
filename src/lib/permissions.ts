import type { UserRole } from "@prisma/client";

export type Permission =
  | "users:manage"
  | "campaigns:manage"
  | "campaigns:read"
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
    "campaigns:read",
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
    "campaigns:read",
    "donations:read",
    "donations:validate",
    "expenses:create",
    "expenses:read",
    "expenses:manage",
    "treasury:read",
    "reports:read",
    "audit:read",
  ],
  COLLECTOR: ["campaigns:read", "donations:create", "donations:read"],
  PROJECT_MANAGER: ["campaigns:manage", "campaigns:read", "donations:read", "expenses:create", "expenses:read", "reports:read"],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}
