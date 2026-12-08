import { createHmac } from "node:crypto";
import { prisma } from "@/lib/prisma";

type Bucket = { count: number; resetAt: Date };

function clientKey(request: Request, scope: string) {
  const secret = process.env.RATE_LIMIT_HASH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("RATE_LIMIT_SECRET_NOT_CONFIGURED");
  // The deployment reverse proxy must overwrite these headers with the real client IP.
  const address = request.headers.get("cf-connecting-ip")
    || request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  return createHmac("sha256", secret).update(scope).update(":").update(address).digest("hex");
}

export async function enforceRateLimit(request: Request, scope: string, limit: number, windowMs: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const key = clientKey(request, scope);
  const rows = await prisma.$queryRaw<Bucket[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt", "updatedAt")
    VALUES (${key}, 1, ${resetAt}, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimitBucket"."resetAt" END,
      "updatedAt" = ${now}
    RETURNING "count", "resetAt"
  `;
  const bucket = rows[0];
  if (!bucket) throw new Error("RATE_LIMIT_STORAGE_UNAVAILABLE");
  return { allowed: bucket.count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt.getTime() - now.getTime()) / 1000)) };
}
