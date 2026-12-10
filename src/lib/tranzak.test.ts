import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentMethod } from "@prisma/client";
import {
  createTranzakPayment,
  decimalToMinor,
  isAllowedTranzakCheckoutUrl,
  TranzakError,
  verifyTranzakReturnQuery,
  verifyTranzakSignature,
} from "./tranzak";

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

describe("Tranzak checkout simulation (mock provider)", () => {
  beforeEach(() => {
    vi.stubEnv("TRANZAK_API_KEY", "tk_live_simulation_only");
    vi.stubEnv("TRANZAK_CHECKOUT_HOSTS", "checkout.tranzak.co");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      transaction_id: "sim_tx_123",
      amount: "1250.00",
      currency: "HTG",
      status: "pending",
      payment_url: "https://checkout.tranzak.co/pay/sim_tx_123",
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("creates a pending checkout and sends the selected wallet and exact amount", async () => {
    const result = await createTranzakPayment({
      amountMinor: 125000n, currency: "HTG", method: PaymentMethod.MONCASH,
      customerName: "Donateur Simulation", customerEmail: "simulation@example.org",
      customerPhone: "+50900000000", reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF",
      intentId: "intent_simulation",
    });
    expect(result).toEqual({
      transactionId: "sim_tx_123", amountMinor: 125000n, currency: "HTG",
      paymentUrl: "https://checkout.tranzak.co/pay/sim_tx_123",
    });
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const sent = JSON.parse(String(init?.body));
    expect(sent.payment_method).toBe("moncash");
    expect(sent.amount).toBe(1250);
    expect(sent.metadata.soaty_intent_id).toBe("intent_simulation");
  });

  it("rejects provider amount/currency mismatches and untrusted checkout hosts", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      success: true, transaction_id: "sim_tx_bad", amount: "1249.99",
      currency: "HTG", status: "pending", payment_url: "https://checkout.tranzak.co/pay/sim_tx_bad",
    }), { status: 200 }));
    await expect(createTranzakPayment({
      amountMinor: 125000n, currency: "HTG", method: PaymentMethod.NATCASH,
      customerName: "Donateur Simulation", customerEmail: null, customerPhone: null,
      reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF", intentId: "intent_simulation",
    })).rejects.toThrow("TRANZAK_AMOUNT_CURRENCY_MISMATCH");

    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      success: true, transaction_id: "sim_tx_evil", amount: "1250.00",
      currency: "HTG", status: "pending", payment_url: "https://attacker.example/pay",
    }), { status: 200 }));
    await expect(createTranzakPayment({
      amountMinor: 125000n, currency: "HTG", method: PaymentMethod.NATCASH,
      customerName: "Donateur Simulation", customerEmail: null, customerPhone: null,
      reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF", intentId: "intent_simulation",
    })).rejects.toThrow("INVALID_TRANZAK_PAYMENT_URL");
  });

  it("never calls the provider when only a sandbox key is configured", async () => {
    vi.stubEnv("TRANZAK_API_KEY", "tk_test_not_live");
    await expect(createTranzakPayment({
      amountMinor: 125000n, currency: "HTG", method: PaymentMethod.MONCASH,
      customerName: "Donateur Simulation", customerEmail: null, customerPhone: null,
      reference: "SOATY-PAY-0123456789ABCDEF0123456789ABCDEF", intentId: "intent_simulation",
    })).rejects.toBeInstanceOf(TranzakError);
    expect(fetch).not.toHaveBeenCalled();
  });
});
