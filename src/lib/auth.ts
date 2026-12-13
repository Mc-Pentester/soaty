import { compare } from "bcryptjs";
import { isIP } from "node:net";
import type { NextAuthOptions, User } from "next-auth";
import type { JWT } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { enforceRateLimitByIdentifier } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 30;
const LOGIN_EMAIL_LIMIT = 8;

type CredentialsRequest = {
  headers?: Record<string, string | string[] | undefined>;
};

async function enforceLoginRateLimits(email: string, request?: CredentialsRequest) {
  const forwardedAddress = request?.headers?.["cf-connecting-ip"];
  let clientIp = typeof forwardedAddress === "string" ? forwardedAddress.trim() : "";

  if (process.env.NODE_ENV === "development" && !clientIp) {
    clientIp = "127.0.0.1";
  }

  if (!clientIp || isIP(clientIp) === 0) {
    throw new Error("LOGIN_RATE_LIMIT_UNAVAILABLE");
  }

  const ipLimit = await enforceRateLimitByIdentifier(
    "login-ip",
    clientIp,
    LOGIN_IP_LIMIT,
    LOGIN_RATE_WINDOW_MS
  );

  if (!ipLimit.allowed) return false;

  const emailLimit = await enforceRateLimitByIdentifier(
    "login-email",
    email,
    LOGIN_EMAIL_LIMIT,
    LOGIN_RATE_WINDOW_MS
  );

  return emailLimit.allowed;
}

export async function authorizeCredentials(rawCredentials: unknown, request?: CredentialsRequest) {
  const parsed = credentialsSchema.safeParse(rawCredentials);
  if (!parsed.success) return null;

  const email = parsed.data.email.toLowerCase();
  // Apply both network-wide and mailbox-specific limits before touching the
  // user table or running bcrypt. Missing trusted edge identity fails closed.
  if (!(await enforceLoginRateLimits(email, request))) return null;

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
      async authorize(rawCredentials, request) {
        return authorizeCredentials(rawCredentials, request);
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
