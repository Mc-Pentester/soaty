import { isIP } from "node:net";
import { createHmac } from "node:crypto";
import { prisma } from "@/lib/prisma";

type Bucket = { count: number; resetAt: Date };

function rateLimitSecret() {
  const secret = process.env.RATE_LIMIT_HASH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("RATE_LIMIT_SECRET_NOT_CONFIGURED");
  return secret;
}

function clientKey(request: Request, scope: string) {
  const forwardedAddress = request.headers.get("cf-connecting-ip")?.trim() || "";

  let address = forwardedAddress;

  if (process.env.NODE_ENV === "development" && !address) {
    // Local development only: all localhost requests share this bucket.
    address = "127.0.0.1";
  }

  // Production must always receive a valid trusted Cloudflare IP.
  if (!address || isIP(address) === 0) {
    throw new Error("TRUSTED_CLIENT_IP_UNAVAILABLE");
  }

  return createHmac("sha256", rateLimitSecret())
    .update(scope)
    .update(":")
    .update(address)
    .digest("hex");
}

function identifierKey(scope: string, identifier: string) {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized || normalized.length > 512) throw new Error("RATE_LIMIT_IDENTIFIER_INVALID");
  // Store only a keyed digest; never persist an email address or other raw identifier.
  return createHmac("sha256", rateLimitSecret()).update(scope).update(":").update(normalized).digest("hex");
}

async function enforceBucket(key: string, limit: number, windowMs: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const rows = await prisma.$queryRaw<Bucket[]>\`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "updatedAt")
    VALUES (${key}, 1, ${resetAt}, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimitBucket"."resetAt" END,
      "updatedAt" = ${now}
    RETURNING "count", "resetAt"
  \`;
  const bucket = rows[0];
  if (!bucket) throw new Error("RATE_LIMIT_STORAGE_UNAVAILABLE");
  return {
    allowed: bucket.count <= limit,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt.getTime() - now.getTime()) / 1000)),
  };
}

export async function enforceRateLimit(request: Request, scope: string, limit: number, windowMs: number) {
  return enforceBucket(clientKey(request, scope), limit, windowMs);
}

export async function enforceRateLimitByIdentifier(scope: string, identifier: string, limit: number, windowMs: number) {
  return enforceBucket(identifierKey(scope, identifier), limit, windowMs);
}
