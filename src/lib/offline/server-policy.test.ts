import { describe, expect, it } from "vitest";
import { canSyncOfflineDraft, permittedOfflineDraftTypes } from "./server-policy";

describe("server-side offline draft permissions", () => {
  it("uses the operational role permission catalogue", () => {
    expect(canSyncOfflineDraft("COLLECTOR", "donation.draft")).toBe(true);
    expect(canSyncOfflineDraft("COLLECTOR", "beneficiary.draft")).toBe(true);
    expect(canSyncOfflineDraft("COLLECTOR", "campaign.draft")).toBe(false);
    expect(canSyncOfflineDraft("PROJECT_MANAGER", "campaign.draft")).toBe(true);
    expect(canSyncOfflineDraft("MEMBER", "donation.draft")).toBe(false);
    expect(canSyncOfflineDraft("SUPERADMIN", "campaign.draft")).toBe(false);
  });

  it("never authorizes an unknown or financial action type", () => {
    expect(canSyncOfflineDraft("ADMIN", "payment.confirm")).toBe(false);
    expect(canSyncOfflineDraft("ADMIN", "treasury.approve")).toBe(false);
    expect(canSyncOfflineDraft("ADMIN", "expense.disburse")).toBe(false);
  });

  it("returns only types currently permitted for the database role", () => {
    expect(permittedOfflineDraftTypes("MEMBER")).toEqual([]);
    expect(permittedOfflineDraftTypes("COLLECTOR")).toEqual([
      "donation.draft", "beneficiary.draft",
    ]);
  });
});
