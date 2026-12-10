import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hashVerificationToken } from "@/lib/resend";
import { readLimitedBody } from "@/lib/read-limited-body";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({ token: z.string().min(32).max(128) }).strict();

function redirect(destination: URL) {
  return NextResponse.redirect(destination, {
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: Request) {
  // Mail security scanners prefetch links. GET must never consume or verify a token.
  const url = new URL(request.url);
  const destination = new URL("/verifier-email", url.origin);
  const token = url.searchParams.get("token") ?? "";
  if (token.length >= 32 && token.length <= 128) destination.searchParams.set("token", token);
  else destination.searchParams.set("status", "invalid");
  const lang = url.searchParams.get("lang");
  if (lang === "ht" || lang === "en") destination.searchParams.set("lang", lang);
  return redirect(destination);
}

export async function POST(request: Request) {
  try {
    const limit = await enforceRateLimit(request, "public-email-verification", 5, 60 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );

    const body = await readLimitedBody(request, 2_048);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });

    let input: z.infer<typeof schema>;
    try {
      input = schema.parse(JSON.parse(body));
    } catch {
      return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 400 });
    }

    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashVerificationToken(input.token) },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!record) return NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
    if (record.expiresAt <= new Date()) {
      await prisma.emailVerificationToken.delete({ where: { id: record.id } });
      return NextResponse.json({ error: "TOKEN_EXPIRED" }, { status: 410 });
    }

    const verified = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: record.userId, role: "MEMBER", emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.emailVerificationToken.deleteMany({ where: { userId: record.userId } });
      return result.count === 1;
    });
    return verified
      ? NextResponse.json({ message: "EMAIL_VERIFIED" })
      : NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "VERIFICATION_UNAVAILABLE" }, { status: 503 });
  }
}
