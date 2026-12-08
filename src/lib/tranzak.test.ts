import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decimalToMinor, verifyTranzakSignature } from "@/lib/tranzak";

describe("Tranzak webhook security", () => {
  it("verifies HMAC over the exact raw body", () => {
    const body = '{"event":"payment.success","data":{"transaction_id":"123"}}';
    const secret = "whsec_unit_test_secret";
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyTranzakSignature(body, signature, secret)).toBe(true);
    expect(verifyTranzakSignature(body + " ", signature, secret)).toBe(false);
    expect(verifyTranzakSignature(body, "invalid", secret)).toBe(false);
  });
  it("converts provider decimal amounts without floating point arithmetic", () => {
    expect(decimalToMinor("1500.25")).toBe(150025n);
    expect(decimalToMinor("1")).toBe(100n);
    expect(() => decimalToMinor("1.234")).toThrow();
  });
});
