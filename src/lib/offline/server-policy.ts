import type { UserRole } from "@prisma/client";
import { hasPermission, type Permission } from "@/lib/permissions";
import { isOfflineDraftType, type OfflineDraftType } from "./types";

const REQUIRED_PERMISSION: Record<OfflineDraftType, Permission> = {
  "donation.draft": "donations:create",
  "campaign.draft": "campaigns:manage",
  "beneficiary.draft": "beneficiaries:manage",
};

export function canSyncOfflineDraft(role: UserRole, type: unknown): type is OfflineDraftType {
  return isOfflineDraftType(type) && hasPermission(role, REQUIRED_PERMISSION[type]);
}

export function permittedOfflineDraftTypes(role: UserRole): OfflineDraftType[] {
  return (["donation.draft", "campaign.draft", "beneficiary.draft"] as const)
    .filter((type) => canSyncOfflineDraft(role, type));
}
