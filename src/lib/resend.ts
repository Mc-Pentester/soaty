import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function hashVerificationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueEmailVerificationToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await prisma.emailVerificationToken.deleteMany({ where: { userId } });
  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash: hashVerificationToken(token),
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    },
  });
  return token;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

export async function sendEmailVerification(email: string, name: string, token: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const publicUrl = process.env.SOATY_PUBLIC_URL;
  if (!apiKey || !from || !publicUrl) throw new Error("RESEND_NOT_CONFIGURED");

  const origin = new URL(publicUrl);
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") {
    throw new Error("SOATY_PUBLIC_URL_MUST_USE_HTTPS");
  }
  const verificationUrl = new URL("/api/public/verify-email", origin);
  verificationUrl.searchParams.set("token", token);
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verificationUrl.toString());

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Confirmez votre adresse e-mail SOATY",
      text: `Bonjour ${name},\n\nConfirmez votre adresse e-mail en ouvrant ce lien (valable 24 heures) :\n${verificationUrl}\n\nSi vous n'avez pas créé ce compte, ignorez ce message.`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#173b59"><h2>Bienvenue sur SOATY</h2><p>Bonjour ${safeName},</p><p>Confirmez votre adresse e-mail pour activer votre espace donateur.</p><p><a href="${safeUrl}" style="display:inline-block;background:#176b4b;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none">Confirmer mon adresse e-mail</a></p><p>Ce lien expire dans 24 heures. Si vous n'avez pas créé ce compte, ignorez ce message.</p><p>SOATY — Sove Avni Timoun Yo</p></div>`,
    }),
  });
  if (!response.ok) throw new Error("RESEND_DELIVERY_FAILED");
  return response.json() as Promise<{ id?: string }>;
}
