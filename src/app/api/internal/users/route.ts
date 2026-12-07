import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const createUserSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  name: z.string().trim().min(2).max(120),
  role: z.nativeEnum(UserRole),
  password: z.string().min(14).max(128),
});

const updateUserSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(2).max(120).optional(),
  role: z.nativeEnum(UserRole).optional(),
  active: z.boolean().optional(),
}).refine((value) => value.name !== undefined || value.role !== undefined || value.active !== undefined, {
  message: "NO_CHANGES",
});

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) {
    const status = error.message === "UNAUTHENTICATED" ? 401 : 403;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return NextResponse.json({ error: "EMAIL_ALREADY_EXISTS" }, { status: 409 });
  }
  if (error instanceof Error && error.message === "LAST_ACTIVE_ADMIN") {
    return NextResponse.json({ error: "LAST_ACTIVE_ADMIN" }, { status: 409 });
  }
  if (error instanceof Error && error.message === "SELF_ROLE_CHANGE") {
    return NextResponse.json({ error: "SELF_ROLE_CHANGE" }, { status: 409 });
  }
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requirePermission("users:manage");
    const users = await prisma.user.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 100,
      select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
    });
    return NextResponse.json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requirePermission("users:manage");
    const input = createUserSchema.parse(await request.json());
    const passwordHash = await hash(input.password, 12);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email,
          name: input.name,
          role: input.role,
          passwordHash,
          active: true,
        },
        select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE",
          entityType: "User",
          entityId: created.id,
          actorId: actor.id,
          after: { email: created.email, name: created.name, role: created.role, active: created.active },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("users:manage");
    const input = updateUserSchema.parse(await request.json());

    if (input.id === actor.id && (input.active === false || (input.role && input.role !== actor.role))) {
      throw new Error("SELF_ROLE_CHANGE");
    }

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: input.id },
        select: { id: true, email: true, name: true, role: true, active: true },
      });
      if (!existing) return null;

      const nextRole = input.role ?? existing.role;
      const nextActive = input.active ?? existing.active;
      const removesActiveAdmin = existing.role === UserRole.ADMIN && existing.active &&
        (nextRole !== UserRole.ADMIN || !nextActive);

      if (removesActiveAdmin) {
        const otherActiveAdmins = await tx.user.count({
          where: { role: UserRole.ADMIN, active: true, id: { not: existing.id } },
        });
        if (otherActiveAdmins === 0) throw new Error("LAST_ACTIVE_ADMIN");
      }

      const updated = await tx.user.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
        select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
      });

      await tx.auditLog.create({
        data: {
          action: "UPDATE",
          entityType: "User",
          entityId: updated.id,
          actorId: actor.id,
          before: { email: existing.email, name: existing.name, role: existing.role, active: existing.active },
          after: { email: updated.email, name: updated.name, role: updated.role, active: updated.active },
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!user) return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
