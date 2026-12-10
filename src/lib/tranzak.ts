import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { PaymentMethod } from "@prisma/client";

const API_BASE = "https://api.tranzak.co/api/gateway/v1";
const createResponseSchema = z.object({ success: z.literal(true), transaction_id: z.string().min(1).max(100), amount: z.string().or(z.number()), currency: z.enum(["HTG", "USD"]), status: z.string(), payment_url: z.string().url() });
const paymentSchema = z.object({ transaction_id: z.string(), amount: z.string().or(z.number()), currency: z.enum(["HTG", "USD"]), status: z.enum(["pending", "processing", "completed", "failed"]), reference: z.string() });

export class TranzakError extends Error {
  constructor(message: string) { super(message); this.name = "TranzakError"; }
}

function liveApiKey() {
  const key = process.env.TRANZAK_API_KEY;
  // Test keys are deliberately refused: sandbox activity must never be booked as real donations.
  if (!key?.startsWith("tk_live_")) throw new TranzakError("PAYMENT_PROVIDER_NOT_CONFIGURED_FOR_LIVE");
  return key;
}

export function webhookSecret() {
  const secret = process.env.TRANZAK_WEBHOOK_SECRET;
  if (!secret || !secret.startsWith("whsec_")) throw new TranzakError("PAYMENT_WEBHOOK_SECRET_NOT_CONFIGURED");
  return secret;
}

export function decimalToMinor(value: string | number): bigint {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw new TranzakError("INVALID_PROVIDER_AMOUNT");
  return BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0"));
}

async function providerRequest(path: string, init?: RequestInit) {
  const response = await fetch(API_BASE + path, {
    ...init,
    headers: { "X-Api-Key": liveApiKey(), "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null) as unknown;
  if (!response.ok) throw new TranzakError("TRANZAK_REQUEST_FAILED_" + response.status);
  return body;
}

export function isAllowedTranzakCheckoutUrl(value: string, configuredHosts = process.env.TRANZAK_CHECKOUT_HOSTS || "") {
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") return false;
  const hosts = configuredHosts.split(",").map(host => host.trim().toLowerCase()).filter(Boolean);
  if (hosts.length === 0) return false;
  return hosts.includes(url.hostname.toLowerCase());
}

export async function createTranzakPayment(input: { amountMinor: bigint; currency: "HTG"; method: PaymentMethod; customerName: string; customerEmail: string | null; customerPhone: string | null; reference: string; intentId: string }) {
  const amount = Number(input.amountMinor) / 100;
  if (!Number.isFinite(amount) || amount < 1) throw new TranzakError("INVALID_PAYMENT_AMOUNT");
  const body = await providerRequest("/payments", {
    method: "POST",
    body: JSON.stringify({ amount, currency: input.currency, payment_method: input.method.toLowerCase(), customer_name: input.customerName, ...(input.customerEmail ? { customer_email: input.customerEmail } : {}), ...(input.customerPhone ? { customer_phone: input.customerPhone } : {}), reference: input.reference, description: "Contribution SOATY", metadata: { soaty_intent_id: input.intentId } }),
  });
  const parsed = createResponseSchema.safeParse(body);
  if (!parsed.success) throw new TranzakError("INVALID_TRANZAK_CREATE_RESPONSE");
  const paymentUrl = new URL(parsed.data.payment_url);
  if (paymentUrl.protocol !== "https:" || paymentUrl.username || paymentUrl.password) throw new TranzakError("INVALID_TRANZAK_PAYMENT_URL");
  const providerAmountMinor = decimalToMinor(parsed.data.amount);
  if (parsed.data.currency !== input.currency || providerAmountMinor !== input.amountMinor) throw new TranzakError("TRANZAK_AMOUNT_CURRENCY_MISMATCH");
  return { transactionId: parsed.data.transaction_id, amountMinor: providerAmountMinor, currency: parsed.data.currency, paymentUrl: paymentUrl.toString() };
}

export async function retrieveTranzakPayment(transactionId: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(transactionId)) throw new TranzakError("INVALID_TRANSACTION_ID");
  const body = await providerRequest("/payments/" + encodeURIComponent(transactionId));
  const parsed = z.object({ success: z.literal(true), data: paymentSchema }).safeParse(body);
  if (!parsed.success) throw new TranzakError("INVALID_TRANZAK_PAYMENT_RESPONSE");
  return { transactionId: parsed.data.data.transaction_id, amountMinor: decimalToMinor(parsed.data.data.amount), currency: parsed.data.data.currency, status: parsed.data.data.status, reference: parsed.data.data.reference };
}


export async function verifyTranzakPayment(transactionId: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(transactionId)) throw new TranzakError("INVALID_TRANSACTION_ID");
  const body = await providerRequest("/payments/" + encodeURIComponent(transactionId) + "/verify", { method: "POST" });
  const parsed = z.object({
    success: z.literal(true),
    data: z.object({
      transaction_id: z.string(),
      status: z.enum(["pending", "processing", "completed", "failed"]),
    }),
  }).safeParse(body);
  if (!parsed.success || parsed.data.data.transaction_id !== transactionId) {
    throw new TranzakError("INVALID_TRANZAK_VERIFICATION_RESPONSE");
  }
  return parsed.data.data.status;
}

export async function retrieveTranzakPaymentByReference(reference: string) {
  if (!/^SOATY-PAY-[A-F0-9]{32}$/.test(reference)) throw new TranzakError("INVALID_PAYMENT_REFERENCE");
  const body = await providerRequest("/payments/reference/" + encodeURIComponent(reference));
  const parsed = z.object({ success: z.literal(true), data: paymentSchema }).safeParse(body);
  if (!parsed.success) throw new TranzakError("INVALID_TRANZAK_PAYMENT_RESPONSE");
  return { transactionId: parsed.data.data.transaction_id, amountMinor: decimalToMinor(parsed.data.data.amount), currency: parsed.data.data.currency, status: parsed.data.data.status, reference: parsed.data.data.reference };
}

export function verifyTranzakSignature(rawBody: string, signature: string, secret = webhookSecret()) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function verifyTranzakReturnQuery(rawQuery: string, secret = webhookSecret()) {
  const marker = "&signature=";
  const position = rawQuery.lastIndexOf(marker);
  if (position < 0) return false;
  const signed = rawQuery.slice(0, position);
  const signature = rawQuery.slice(position + marker.length);
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(signed, "utf8").digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export function assertTranzakLiveConfig() {
  liveApiKey();
  webhookSecret();
}
