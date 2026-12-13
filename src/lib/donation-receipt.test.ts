import { afterEach, describe, expect, it, vi } from "vitest";
import { createDonationReceiptAccessToken, createDonationReceiptPdf, DONATION_RECEIPT_TOKEN_TTL_SECONDS, verifyDonationReceiptAccessToken } from "./donation-receipt";

const payload = {
  donationId: "donation_123", language: "HT" as const, donorName: "Mika",
  amountMinor: "125000", currency: "HTG" as const, receiptNumber: "SOATY-20261212-ABC123",
  issuedAt: "2026-12-12T12:00:00.000Z", campaignTitle: "Lekòl pou timoun", channel: "MOBILE_MONEY",
};

describe("shared donation receipt", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  it("generates a valid PDF with the common receipt renderer", async () => {
    const pdf = await createDonationReceiptPdf(payload);
    expect(Buffer.from(pdf).subarray(0, 4).toString()).toBe("%PDF");
  });

  it("signs public receipt access and rejects tampering", () => {
    vi.stubEnv("DONATION_RECEIPT_ACCESS_SECRET", "a-secure-test-secret-with-at-least-32-characters");
    const token = createDonationReceiptAccessToken(payload.donationId, payload.receiptNumber);
    expect(verifyDonationReceiptAccessToken(payload.donationId, payload.receiptNumber, token)).toBe(true);
    expect(verifyDonationReceiptAccessToken("another-donation", payload.receiptNumber, token)).toBe(false);
    expect(verifyDonationReceiptAccessToken(payload.donationId, payload.receiptNumber, token.slice(1))).toBe(false);
  });

  it("rejects receipt links after the 30-day validity period", () => {
    vi.stubEnv("DONATION_RECEIPT_ACCESS_SECRET", "a-secure-test-secret-with-at-least-32-characters");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"));
    const token = createDonationReceiptAccessToken(payload.donationId, payload.receiptNumber);

    vi.setSystemTime(new Date(Date.now() + (DONATION_RECEIPT_TOKEN_TTL_SECONDS + 1) * 1000));
    expect(verifyDonationReceiptAccessToken(payload.donationId, payload.receiptNumber, token)).toBe(false);
  });

  it("rejects tokens issued too far in the future", () => {
    vi.stubEnv("DONATION_RECEIPT_ACCESS_SECRET", "a-secure-test-secret-with-at-least-32-characters");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"));
    const token = createDonationReceiptAccessToken(payload.donationId, payload.receiptNumber);

    vi.setSystemTime(new Date(Date.now() - 61 * 1000));
    expect(verifyDonationReceiptAccessToken(payload.donationId, payload.receiptNumber, token)).toBe(false);
  });

  it("refuses to sign links without a configured secret", () => {
    vi.stubEnv("DONATION_RECEIPT_ACCESS_SECRET", "");
    expect(() => createDonationReceiptAccessToken(payload.donationId, payload.receiptNumber)).toThrow("DONATION_RECEIPT_ACCESS_SECRET_NOT_CONFIGURED");
  });
});
