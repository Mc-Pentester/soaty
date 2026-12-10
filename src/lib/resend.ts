import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
type Language = "fr" | "ht" | "en";

export function hashVerificationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueEmailVerificationToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  // Keep previously issued, unexpired links valid. A failed concurrent resend
  // must never revoke a link that was successfully delivered.
  await prisma.emailVerificationToken.deleteMany({
    where: { userId, expiresAt: { lte: new Date() } },
  });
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

const messages = {
  fr: {
    subject: "Confirmez votre adresse e-mail SOATY",
    greeting: (name: string) => `Bonjour ${name},`,
    intro: "Confirmez votre adresse e-mail pour activer votre espace donateur.",
    action: "Confirmer mon adresse e-mail",
    expiry: "Ce lien expire dans 24 heures. Si vous n'avez pas créé ce compte, ignorez ce message.",
  },
  ht: {
    subject: "Konfime adrès imèl SOATY ou",
    greeting: (name: string) => `Bonjou ${name},`,
    intro: "Konfime adrès imèl ou pou aktive espas donatè ou.",
    action: "Konfime adrès imèl mwen",
    expiry: "Lyen sa a ap ekspire nan 24 èdtan. Si se pa ou ki kreye kont sa a, inyore mesaj sa a.",
  },
  en: {
    subject: "Verify your SOATY email address",
    greeting: (name: string) => `Hello ${name},`,
    intro: "Verify your email address to activate your donor account.",
    action: "Verify my email address",
    expiry: "This link expires in 24 hours. If you did not create this account, ignore this message.",
  },
} satisfies Record<Language, {
  subject: string;
  greeting: (name: string) => string;
  intro: string;
  action: string;
  expiry: string;
}>;

export async function sendEmailVerification(email: string, name: string, token: string, lang: Language = "fr") {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const publicUrl = process.env.SOATY_PUBLIC_URL;
  if (!apiKey || !from || !publicUrl) throw new Error("RESEND_NOT_CONFIGURED");

  const origin = new URL(publicUrl);
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") {
    throw new Error("SOATY_PUBLIC_URL_MUST_USE_HTTPS");
  }
  if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) {
    throw new Error("SOATY_PUBLIC_URL_MUST_BE_ORIGIN");
  }
  const verificationUrl = new URL("/api/public/verify-email", origin);
  verificationUrl.searchParams.set("token", token);
  verificationUrl.searchParams.set("lang", lang);
  const t = messages[lang];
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
      subject: t.subject,
      text: `${t.greeting(name)}\n\n${t.intro}\n${verificationUrl}\n\n${t.expiry}`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#173b59"><h2>SOATY</h2><p>${escapeHtml(t.greeting(name))}</p><p>${escapeHtml(t.intro)}</p><p><a href="${safeUrl}" style="display:inline-block;background:#176b4b;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none">${escapeHtml(t.action)}</a></p><p>${escapeHtml(t.expiry)}</p><p>SOATY — Sove Avni Timoun Yo</p></div>`,
    }),
  });
  if (!response.ok) throw new Error("RESEND_DELIVERY_FAILED");
  return response.json() as Promise<{ id?: string }>;
}
