import { after, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, enforceRateLimitByIdentifier } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";
import { hashVerificationToken, issueEmailVerificationToken, sendEmailVerification } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()), lang: z.enum(["fr", "ht", "en"]).optional().default("fr") }).strict();
const genericResponse = () => NextResponse.json({ message: "IF_ACCOUNT_NEEDS_VERIFICATION_EMAIL_SENT" });

export async function POST(request: Request) {
  try {
    // First limit by trusted edge IP before reading or parsing the body.
    const ipLimit = await enforceRateLimit(request, "public-verification-resend-ip", 3, 60 * 60 * 1000);
    if (!ipLimit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } });

    const body = await readLimitedBody(request, 2_048);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = schema.parse(JSON.parse(body));

    // A second independent bucket limits attempts against one mailbox, even
    // when requests originate from many IP addresses. The key is HMACed.
    const emailLimit = await enforceRateLimitByIdentifier(
      "public-verification-resend-email",
      input.email,
      2,
      60 * 60 * 1000,
    );
    if (!emailLimit.allowed) return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } },
    );

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, name: true, email: true, role: true, emailVerifiedAt: true },
    });
    if (!user || user.role !== "MEMBER" || user.emailVerifiedAt) return genericResponse();

    // Do not let Resend latency reveal whether the mailbox belongs to a member.
    // Next.js keeps this task alive after the response on supported runtimes.
    after(async () => {
      let token: string;
      try {
        token = await issueEmailVerificationToken(user.id);
      } catch {
        return;
      }

      try {
        await sendEmailVerification(user.email, user.name, token, input.lang);
      } catch {
        // Delete only this failed delivery's token; never invalidate another
        // concurrently delivered verification link.
        await prisma.emailVerificationToken.deleteMany({
          where: { userId: user.id, tokenHash: hashVerificationToken(token) },
        }).catch(() => undefined);
      }
    });

    return genericResponse();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    return NextResponse.json({ error: "VERIFICATION_RESEND_UNAVAILABLE" }, { status: 503 });
  }
}
