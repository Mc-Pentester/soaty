import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { z } from "zod";
import { AuthorizationError, requireSuperadmin } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const createSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(14).max(128),
});
const updateSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(2).max(120).optional(),
  active: z.boolean().optional(),
}).refine((value) => value.name !== undefined || value.active !== undefined, { message: "NO_CHANGES" });

function errorResponse(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "EMAIL_ALREADY_EXISTS" }, { status: 409 });
  if (error instanceof Error && error.message === "LAST_ACTIVE_ADMIN") return NextResponse.json({ error: "LAST_ACTIVE_ADMIN" }, { status: 409 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function GET() {
  try {
    await requireSuperadmin();
    const admins = await prisma.user.findMany({
      where: { role: UserRole.ADMIN },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
    });
    return NextResponse.json({ admins });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireSuperadmin();
    const input = createSchema.parse(await parseJsonBody(request));
    const passwordHash = await hash(input.password, 12);
    const admin = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash, role: UserRole.ADMIN, active: true },
        select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          action: "CREATE", entityType: "User", entityId: created.id, actorId: actor.id,
          after: { email: created.email, name: created.name, role: created.role, active: created.active },
          reason: "Création d'un administrateur opérationnel par le superadministrateur",
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ admin }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireSuperadmin();
    const input = updateSchema.parse(await parseJsonBody(request));
    const admin = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: input.id },
        select: { id: true, email: true, name: true, role: true, active: true },
      });
      if (!existing || existing.role !== UserRole.ADMIN) return null;
      const nextActive = input.active ?? existing.active;
      if (existing.active && !nextActive) {
        const otherActiveAdmins = await tx.user.count({
          where: { role: UserRole.ADMIN, active: true, id: { not: existing.id } },
        });
        if (otherActiveAdmins === 0) throw new Error("LAST_ACTIVE_ADMIN");
      }
      const updated = await tx.user.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
          sessionVersion: { increment: 1 },
        },
        select: { id: true, email: true, name: true, role: true, active: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          action: "UPDATE", entityType: "User", entityId: updated.id, actorId: actor.id,
          before: { email: existing.email, name: existing.name, role: existing.role, active: existing.active },
          after: { email: updated.email, name: updated.name, role: updated.role, active: updated.active },
          reason: "Modification d'un administrateur opérationnel par le superadministrateur",
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!admin) return NextResponse.json({ error: "ADMIN_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ admin });
  } catch (error) {
    if (error instanceof Error && error.message === "LAST_ACTIVE_ADMIN") return NextResponse.json({ error: "LAST_ACTIVE_ADMIN" }, { status: 409 });
    return errorResponse(error);
  }
}
