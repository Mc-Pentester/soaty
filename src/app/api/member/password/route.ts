import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { AuthorizationError, requireRole } from "@/lib/authorization";
import { enforceRateLimit } from "@/lib/rate-limit";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(14).max(128),
}).refine((value) => value.currentPassword !== value.newPassword, {
  path: ["newPassword"],
  message: "PASSWORD_UNCHANGED",
});

export async function POST(request: Request) {
  try {
    const user = await requireRole(Object.values(UserRole));
    const limit = await enforceRateLimit(request, "password-change", 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json({ error: "RATE_LIMITED" }, {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      });
    }

    const input = passwordChangeSchema.parse(await parseJsonBody(request));
    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, active: true },
    });
    if (!current?.active) return NextResponse.json({ error: "ACCOUNT_UNAVAILABLE" }, { status: 403 });

    const validCurrentPassword = await compare(input.currentPassword, current.passwordHash);
    if (!validCurrentPassword) return NextResponse.json({ error: "CURRENT_PASSWORD_INVALID" }, { status: 400 });

    const passwordHash = await hash(input.newPassword, 12);
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: user.id, active: true, passwordHash: current.passwordHash },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      if (result.count !== 1) return false;
      await tx.auditLog.create({
        data: {
          action: "UPDATE",
          entityType: "UserPassword",
          entityId: user.id,
          actorId: user.id,
          after: { passwordChanged: true, sessionsRevoked: true },
        },
      });
      return true;
    });
    if (!updated) return NextResponse.json({ error: "PASSWORD_CHANGE_CONFLICT" }, { status: 409 });

    return NextResponse.json({ success: true, sessionsRevoked: true });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
    }
    if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
    if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
