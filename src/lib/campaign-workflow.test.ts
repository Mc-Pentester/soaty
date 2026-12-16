import { describe, expect, it } from "vitest";
import {
  canEditCampaign,
  canProjectManagerAccessCampaign,
  canSubmitCampaign,
  hasValidCampaignDecisionReason,
  requiresCampaignDecisionReason,
} from "./campaign-workflow";

describe("campaign ownership", () => {
  it("allows a project manager to access only campaigns they created", () => {
    expect(canProjectManagerAccessCampaign("manager-a", "manager-a")).toBe(true);
    expect(canProjectManagerAccessCampaign("manager-b", "manager-a")).toBe(false);
    expect(canProjectManagerAccessCampaign(null, "manager-a")).toBe(false);
  });
});

describe("campaign editing and submission states", () => {
  it("allows editing and resubmission of drafts and campaigns returned for changes", () => {
    for (const status of ["DRAFT", "CHANGES_REQUESTED"] as const) {
      expect(canEditCampaign(status)).toBe(true);
      expect(canSubmitCampaign(status)).toBe(true);
    }
  });

  it("does not allow editing or resubmitting rejected or reviewed campaigns", () => {
    for (const status of ["PENDING_APPROVAL", "REJECTED", "APPROVED", "PUBLISHED", "SUSPENDED", "COMPLETED", "ARCHIVED"] as const) {
      expect(canEditCampaign(status)).toBe(false);
      expect(canSubmitCampaign(status)).toBe(false);
    }
  });
});

describe("campaign decision reasons", () => {
  it("requires a non-empty reason for correction requests and rejections", () => {
    expect(requiresCampaignDecisionReason("request_changes")).toBe(true);
    expect(requiresCampaignDecisionReason("reject")).toBe(true);
    expect(hasValidCampaignDecisionReason("request_changes", "Préciser le budget")).toBe(true);
    expect(hasValidCampaignDecisionReason("reject", "Dossier incomplet")).toBe(true);
    expect(hasValidCampaignDecisionReason("reject", "   ")).toBe(false);
    expect(hasValidCampaignDecisionReason("request_changes", undefined)).toBe(false);
    expect(hasValidCampaignDecisionReason("reject", "x".repeat(501))).toBe(false);
  });

  it("does not require a reason for ordinary workflow actions", () => {
    expect(requiresCampaignDecisionReason("approve")).toBe(false);
    expect(hasValidCampaignDecisionReason("approve", undefined)).toBe(true);
  });
});
