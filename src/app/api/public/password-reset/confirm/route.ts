import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";
import { hashVerificationToken } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(14).max(128),
}).strict();

export async function POST(request: Request) {
  try {
    const limit = await enforceRateLimit(request, "password-reset-confirm", 5, 60 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    const body = await readLimitedBody(request, 2_048);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    let input: z.infer<typeof schema>;
    try { input = schema.parse(JSON.parse(body)); }
    catch { return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 }); }

    const tokenHash = hashVerificationToken(input.token);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!record) return NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
    if (record.expiresAt <= new Date()) {
      await prisma.passwordResetToken.deleteMany({ where: { id: record.id } });
      return NextResponse.json({ error: "TOKEN_EXPIRED" }, { status: 410 });
    }

    const passwordHash = await hash(input.password, 12);
    const changed = await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.deleteMany({
        where: { id: record.id, userId: record.userId, expiresAt: { gt: new Date() } },
      });
      if (consumed.count !== 1) return false;
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } });
      await tx.passwordResetToken.deleteMany({ where: { userId: record.userId } });
      return true;
    });
    return changed
      ? NextResponse.json({ message: "PASSWORD_RESET_COMPLETE" })
      : NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "PASSWORD_RESET_UNAVAILABLE" }, { status: 503 });
  }
}
