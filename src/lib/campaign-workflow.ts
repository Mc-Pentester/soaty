export type CampaignWorkflowStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "CHANGES_REQUESTED"
  | "REJECTED"
  | "APPROVED"
  | "PUBLISHED"
  | "SUSPENDED"
  | "COMPLETED"
  | "ARCHIVED";

export type CampaignDecisionAction = "request_changes" | "reject";

export function canProjectManagerAccessCampaign(createdById: string | null, actorId: string): boolean {
  return createdById !== null && createdById === actorId;
}

export function canEditCampaign(status: CampaignWorkflowStatus): boolean {
  return status === "DRAFT" || status === "CHANGES_REQUESTED";
}

export function canSubmitCampaign(status: CampaignWorkflowStatus): boolean {
  return canEditCampaign(status);
}

export function requiresCampaignDecisionReason(action: string): action is CampaignDecisionAction {
  return action === "request_changes" || action === "reject";
}

export function hasValidCampaignDecisionReason(action: string, reason: string | undefined): boolean {
  return !requiresCampaignDecisionReason(action) || Boolean(reason?.trim() && reason.trim().length <= 500);
}
