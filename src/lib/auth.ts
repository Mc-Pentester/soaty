import { compare } from "bcryptjs";
import type { NextAuthOptions, User } from "next-auth";
import type { JWT } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export async function authorizeCredentials(rawCredentials: unknown) {
  const parsed = credentialsSchema.safeParse(rawCredentials);
  if (!parsed.success) return null;

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true, email: true, name: true, passwordHash: true,
      role: true, active: true, emailVerifiedAt: true, sessionVersion: true,
    },
  });

  if (!user?.active) return null;
  const validPassword = await compare(parsed.data.password, user.passwordHash);
  if (!validPassword) return null;
  if (user.role === "MEMBER" && !user.emailVerifiedAt) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }

  return {
    id: user.id, email: user.email, name: user.name,
    role: user.role, sessionVersion: user.sessionVersion,
  };
}

/**
 * Revalidates each JWT against the current account state. A password reset
 * increments sessionVersion, invalidating every previously issued JWT.
 * Old tokens without a version are intentionally rejected after deployment.
 */
export async function refreshSessionToken(token: JWT, authenticatedUser?: User) {
  if (authenticatedUser) {
    token.sub = authenticatedUser.id;
    token.role = authenticatedUser.role;
    token.sessionVersion = authenticatedUser.sessionVersion;
  }

  if (!token.sub || typeof token.sessionVersion !== "number") {
    delete token.sub;
    delete token.role;
    delete token.sessionVersion;
    return token;
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: token.sub },
    select: { role: true, active: true, sessionVersion: true },
  });

  if (!currentUser?.active || currentUser.sessionVersion !== token.sessionVersion) {
    delete token.sub;
    delete token.role;
    delete token.sessionVersion;
    return token;
  }

  // Keep the role in the token synchronized with the database.
  token.role = currentUser.role;
  return token;
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/connexion" },
  providers: [
    CredentialsProvider({
      name: "SOATY",
      credentials: {
        email: { label: "Courriel", type: "email" },
        password: { label: "Mot de passe", type: "password" },
      },
      async authorize(rawCredentials) {
        return authorizeCredentials(rawCredentials);
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      return refreshSessionToken(token, user);
    },
    async session({ session, token }) {
      if (session.user && token.sub && token.role) {
        session.user.id = token.sub;
        session.user.role = token.role;
      }
      return session;
    },
  },
};
