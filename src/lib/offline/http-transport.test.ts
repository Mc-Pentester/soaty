import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchServerOfflineDrafts } from "./http-transport";

afterEach(() => vi.unstubAllGlobals());

describe("offline sync HTTP transport", () => {
  it("fetches only the authenticated session's encrypted server drafts", async () => {
    const draft = {
      draftId: "4e28c47d-4e9f-44d2-9f9d-2b5b39c27d20",
      type: "campaign.draft",
      ciphertext: "ciphertext",
      iv: "iv",
      keyVersion: 1,
      version: 3,
      updatedAt: "2026-12-17T12:00:00.000Z",
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ drafts: [draft] }), {
      status: 200, headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchServerOfflineDrafts()).resolves.toEqual([draft]);
    expect(fetchMock).toHaveBeenCalledWith("/api/sync/offline", expect.objectContaining({
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    }));
  });

  it("fails closed when the server revokes offline access", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
    await expect(fetchServerOfflineDrafts()).rejects.toThrow("OFFLINE_SYNC_ACCESS_REVOKED");
  });

  it("rejects malformed server envelopes instead of persisting them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      drafts: [{ draftId: "draft-1", type: "payment.confirm", ciphertext: "x", iv: "y", keyVersion: 1, version: 1, updatedAt: "now" }],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    await expect(fetchServerOfflineDrafts()).rejects.toThrow("OFFLINE_SERVER_DRAFT_INVALID");
  });
});
