import { getServerSession } from "next-auth";
import { UserRole } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Permission } from "@/lib/permissions";

export class AuthorizationError extends Error {
  constructor(message = "FORBIDDEN") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Re-checks the account in PostgreSQL on every protected server operation.
 * This makes account deactivation and role changes effective without waiting
 * for the JWT to expire.
 */
export async function requirePermission(permission: Permission) {
  const session = await getServerSession(authOptions);
  const sessionUserId = session?.user?.id;
  if (!sessionUserId) throw new AuthorizationError("UNAUTHENTICATED");

  const user = await prisma.user.findUnique({
    where: { id: sessionUserId },
    select: { id: true, email: true, name: true, role: true, active: true },
  });

  if (!user?.active || !hasPermission(user.role, permission)) {
    throw new AuthorizationError();
  }
  return user;
}

export async function requireRole(roles: readonly UserRole[]) {
  const session = await getServerSession(authOptions);
  const sessionUserId = session?.user?.id;
  if (!sessionUserId) throw new AuthorizationError("UNAUTHENTICATED");

  const user = await prisma.user.findUnique({
    where: { id: sessionUserId },
    select: { id: true, email: true, name: true, role: true, active: true },
  });

  if (!user?.active || !roles.includes(user.role)) throw new AuthorizationError();
  return user;
}


/** Platform-only authorization; SUPERADMIN is not an operational staff role. */
export async function requireSuperadmin() {
  return requireRole([UserRole.SUPERADMIN]);
}
