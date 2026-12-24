const ADMIN_WORKSPACE_ROLES = new Set([
  "ADMIN",
  "TREASURER",
  "COLLECTOR",
  "PROJECT_MANAGER",
  "PROGRAM_MANAGER",
  "EXPENSE_MANAGER",
  "FINANCE_APPROVER",
  "ACCOUNTANT",
  "BENEFICIARY_MANAGER",
  "IMPACT_OFFICER",
  "COMMUNICATIONS_MANAGER",
  "VOLUNTEER_COORDINATOR",
  "AUDITOR",
]);

export function isAdminWorkspaceRole(role: unknown): boolean {
  return typeof role === "string" && ADMIN_WORKSPACE_ROLES.has(role);
}

export function isPlatformRole(role: unknown): boolean {
  return role === "SUPERADMIN";
}
