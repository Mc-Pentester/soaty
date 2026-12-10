import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, enforceRateLimitByIdentifier } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";
import { issueEmailVerificationToken, sendEmailVerification } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(14).max(128),
  lang: z.enum(["fr", "ht", "en"]).optional().default("fr"),
}).strict();

export async function POST(request: Request) {
  try {
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !process.env.SOATY_PUBLIC_URL) {
      return NextResponse.json({ error: "EMAIL_SERVICE_UNAVAILABLE" }, { status: 503 });
    }
    let rateLimit: { allowed: boolean; retryAfterSeconds: number };
    try {
      rateLimit = await enforceRateLimit(request, "public-registration", 5, 60 * 60 * 1000);
    } catch {
      return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
    }
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", retryAfterSeconds: rateLimit.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
      );
    }

    const body = await readLimitedBody(request, 8_192);
    if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    const input = registrationSchema.parse(JSON.parse(body));
    // A separate keyed bucket prevents one mailbox from being targeted through
    // many source IPs. The raw email address is never stored in rate-limit rows.
    let emailLimit: { allowed: boolean; retryAfterSeconds: number };
    try {
      emailLimit = await enforceRateLimitByIdentifier(
        "public-registration-email",
        input.email,
        3,
        60 * 60 * 1000,
      );
    } catch {
      return NextResponse.json({ error: "RATE_LIMIT_UNAVAILABLE" }, { status: 503 });
    }
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } },
      );
    }

    const passwordHash = await hash(input.password, 12);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          role: "MEMBER",
          active: true,
        },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entityType: "User",
          entityId: created.id,
          after: { name: created.name, email: created.email, role: created.role, source: "public_registration" },
        },
      });
      return created;
    });

    try {
      const token = await issueEmailVerificationToken(user.id);
      await sendEmailVerification(user.email, user.name, token, input.lang);
    } catch {
      await prisma.$transaction([
        prisma.auditLog.deleteMany({ where: { entityType: "User", entityId: user.id } }),
        prisma.user.delete({ where: { id: user.id } }),
      ]);
      return NextResponse.json({ error: "EMAIL_DELIVERY_FAILED" }, { status: 503 });
    }

    return NextResponse.json({ message: "VERIFICATION_EMAIL_SENT" }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Keep the response indistinguishable from a successful registration so the\n      // public endpoint cannot be used to enumerate existing member accounts.\n      return NextResponse.json({ message: "VERIFICATION_EMAIL_SENT" }, { status: 201 });
    }
    return NextResponse.json({ error: "REGISTRATION_FAILED" }, { status: 500 });
  }
}
