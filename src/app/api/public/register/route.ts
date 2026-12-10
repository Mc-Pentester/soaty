import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(14).max(128),
}).strict();

export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > 8_192) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });

    const rateLimit = await enforceRateLimit(request, "public-registration", 5, 60 * 60 * 1000);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", retryAfterSeconds: rateLimit.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
      );
    }

    const input = registrationSchema.parse(await parseJsonBody(request));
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
    if (error instanceof InvalidJsonBodyError) {
      return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "EMAIL_ALREADY_EXISTS" }, { status: 409 });
    }
    if (error instanceof Error && [
      "RATE_LIMIT_SECRET_NOT_CONFIGURED",
      "TRUSTED_CLIENT_IP_UNAVAILABLE",
      "RATE_LIMIT_STORAGE_UNAVAILABLE",
    ].includes(error.message)) {
      return NextResponse.json({ error: "REGISTRATION_TEMPORARILY_UNAVAILABLE" }, { status: 503 });
    }
    return NextResponse.json({ error: "REGISTRATION_FAILED" }, { status: 500 });
  }
}
