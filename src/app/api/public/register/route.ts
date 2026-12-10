import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedBody } from "@/lib/read-limited-body";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(14).max(128),
}).strict();

export async function POST(request: Request) {
  try {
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

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "EMAIL_ALREADY_EXISTS" }, { status: 409 });
    }
    return NextResponse.json({ error: "REGISTRATION_FAILED" }, { status: 500 });
  }
}
