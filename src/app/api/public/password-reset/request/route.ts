import { after, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, enforceRateLimitByIdentifier } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";
import { issuePasswordResetToken, sendPasswordResetEmail } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  lang: z.enum(["fr", "ht", "en"]).optional().default("fr"),
}).strict();
const generic = () => NextResponse.json({ message: "IF_ACCOUNT_CAN_BE_RESET_EMAIL_SENT" });

export async function POST(request: Request) {
  try {
    const ipLimit = await enforceRateLimit(request, "password-reset-request-ip", 5, 60 * 60 * 1000);
    if (!ipLimit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } });
    const body = await readLimitedBody(request, 2_048);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));
    const emailLimit = await enforceRateLimitByIdentifier("password-reset-request-email", input.email, 3, 60 * 60 * 1000);
    if (!emailLimit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } });
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, email: true, name: true, active: true },
    });
    if (user?.active) {
      after(async () => {
        let token: string;
        try { token = await issuePasswordResetToken(user.id); } catch { return; }
        try {
          await sendPasswordResetEmail(user.email, user.name, token, input.lang);
        } catch {
          const { hashVerificationToken } = await import("@/lib/resend");
          await prisma.passwordResetToken.deleteMany({
            where: { userId: user.id, tokenHash: hashVerificationToken(token) },
          }).catch(() => undefined);
        }
      });
    }
    return generic();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    return NextResponse.json({ error: "PASSWORD_RESET_UNAVAILABLE" }, { status: 503 });
  }
}
