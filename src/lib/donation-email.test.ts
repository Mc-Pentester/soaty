import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendDonationReceiptEmail } from "@/lib/donation-email";

const payload = {
  donationId: "donation_123",\n  language: "FR" as const,
  donorName: "Élodie François",
  amountMinor: "125000",
  currency: "HTG" as const,
  receiptNumber: "SOATY-20261210-ABC123",
  issuedAt: "2026-12-10T12:00:00.000Z",
  campaignTitle: "Avenir des enfants",
};

describe("sendDonationReceiptEmail", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "SOATY <receipts@example.org>");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "email_123" }), { status: 200, headers: { "Content-Type": "application/json" } }),
    ));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends a localized confirmation with a valid PDF receipt attachment", async () => {
    const result = await sendDonationReceiptEmail("donor@example.org", "Confirmation SOATY", payload, "outbox_123");
    expect(result).toBe("email_123");
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("soaty-receipt-outbox_123");
    const body = JSON.parse(String(init?.body));
    expect(body.to).toEqual(["donor@example.org"]);
    expect(body.text).toContain(payload.receiptNumber);
    expect(body.html).toContain("Élodie François");
    const attachment = body.attachments[0];
    expect(attachment.filename).toContain(".pdf");
    expect(Buffer.from(attachment.content, "base64").subarray(0, 4).toString()).toBe("%PDF");
  });

  it("uses Haitian Creole copy for Haitian donor language", async () => {\n    const creolePayload = { ...payload, language: "HT" as const };\n    await sendDonationReceiptEmail("donor@example.org", "Konfimasyon", creolePayload, "outbox_ht");\n    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));\n    expect(body.text).toContain("Bonjou Élodie François");\n    expect(body.text).toContain("Mèsi anpil");\n  });\n\n  it("does not call Resend when the receipt payload is invalid", async () => {
    await expect(sendDonationReceiptEmail("donor@example.org", "Confirmation", { ...payload, amountMinor: "12.5" }, "outbox_124"))
      .rejects.toThrow("INVALID_DONATION_RECEIPT_PAYLOAD");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the outbox retryable when Resend rejects the request", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("rejected", { status: 503 }));
    await expect(sendDonationReceiptEmail("donor@example.org", "Confirmation", payload, "outbox_125"))
      .rejects.toThrow("RESEND_DELIVERY_FAILED");
  });
});
