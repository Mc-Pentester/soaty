import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/authorization";

export const PARTNER_STAFF_ROLES = [UserRole.ADMIN, UserRole.PROGRAM_MANAGER, UserRole.PROJECT_MANAGER] as const;
export const PARTNER_DOCUMENT_MANAGER_ROLES = PARTNER_STAFF_ROLES;

export async function requirePartnerSpaceAccess() {
  return requireRole([...PARTNER_STAFF_ROLES, UserRole.PARTNER]);
}
export async function requirePartnerDocumentManager() {
  return requireRole(PARTNER_DOCUMENT_MANAGER_ROLES);
}
export async function requirePartnerInvitationManager() {
  return requireRole([UserRole.ADMIN]);
}
