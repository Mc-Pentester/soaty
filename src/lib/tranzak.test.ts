import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decimalToMinor, isAllowedTranzakCheckoutUrl, verifyTranzakReturnQuery, verifyTranzakSignature } from "./tranzak";

describe("Tranzak webhook security", () => {
  it("verifies HMAC over the exact raw body", () => {
    const body = '{"event":"payment.success","data":{"transaction_id":"123"}}';
    const secret = "whsec_unit_test_secret";
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyTranzakSignature(body, signature, secret)).toBe(true);
    expect(verifyTranzakSignature(body + " ", signature, secret)).toBe(false);
    expect(verifyTranzakSignature(body, "invalid", secret)).toBe(false);
  });
  it("verifies the exact signed return query", () => {
    const signed = "transaction_id=123&status=success&amount=5.00&currency=HTG&timestamp=123&reference=SOATY-PAY-ABC";
    const secret = "whsec_unit_test_secret";
    const signature = createHmac("sha256", secret).update(signed).digest("hex");
    expect(verifyTranzakReturnQuery(signed + "&signature=" + signature, secret)).toBe(true);
    expect(verifyTranzakReturnQuery(signed + "&signature=" + "0".repeat(64), secret)).toBe(false);
  });
  it("converts provider decimal amounts without floating point arithmetic", () => {
    expect(decimalToMinor("1500.25")).toBe(150025n);
    expect(decimalToMinor("1")).toBe(100n);
    expect(() => decimalToMinor("1.234")).toThrow();
  });
});

describe("Tranzak checkout URL allowlist", () => {
  it("allows HTTPS URLs on an explicitly configured exact host", () => {
    expect(isAllowedTranzakCheckoutUrl("https://payments.tranzak.co/checkout/abc", "payments.tranzak.co")).toBe(true);
  });

  it("rejects unconfigured hosts and subdomains", () => {
    expect(isAllowedTranzakCheckoutUrl("https://evil.example/checkout", "payments.tranzak.co")).toBe(false);
    expect(isAllowedTranzakCheckoutUrl("https://sub.payments.tranzak.co/checkout", "payments.tranzak.co")).toBe(false);
  });

  it("rejects insecure URLs, credentials, non-standard ports, and empty configuration", () => {
    expect(isAllowedTranzakCheckoutUrl("http://payments.tranzak.co/checkout", "payments.tranzak.co")).toBe(false);
    expect(isAllowedTranzakCheckoutUrl("https://user:pass@payments.tranzak.co/checkout", "payments.tranzak.co")).toBe(false);
    expect(isAllowedTranzakCheckoutUrl("https://payments.tranzak.co:8443/checkout", "payments.tranzak.co")).toBe(false);
    expect(isAllowedTranzakCheckoutUrl("https://payments.tranzak.co/checkout", "")).toBe(false);
  });

  it("supports multiple exact hostnames", () => {
    expect(isAllowedTranzakCheckoutUrl("https://checkout.example/abc", "payments.tranzak.co, checkout.example")).toBe(true);
  });
});
