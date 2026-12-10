import { NextResponse } from "next/server";
import { z } from "zod";
import { hashVerificationToken } from "@/lib/resend";
import { readLimitedBody } from "@/lib/read-limited-body";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({ token: z.string().min(32).max(128) }).strict();

export async function GET(request: Request) {
  // Email security scanners often prefetch links. Never consume a token on GET.
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const destination = new URL("/verifier-email", url.origin);
  if (token.length >= 32 && token.length <= 128) destination.searchParams.set("token", token);
  else destination.searchParams.set("status", "invalid");
  return NextResponse.redirect(destination);
}

export async function POST(request: Request) {
  const body = await readLimitedBody(request, 2_048);
  if (body === null) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  let input: z.infer<typeof schema>;
  try {
    input = schema.parse(JSON.parse(body));
  } catch {
    return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 400 });
  }

  try {
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashVerificationToken(input.token) },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!record) return NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
    if (record.expiresAt <= new Date()) {
      await prisma.emailVerificationToken.delete({ where: { id: record.id } });
      return NextResponse.json({ error: "TOKEN_EXPIRED" }, { status: 410 });
    }

    const verified = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: record.userId, role: "MEMBER", emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.emailVerificationToken.deleteMany({ where: { userId: record.userId } });
      return result.count === 1;
    });
    return verified
      ? NextResponse.json({ message: "EMAIL_VERIFIED" })
      : NextResponse.json({ error: "INVALID_OR_USED_TOKEN" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "VERIFICATION_UNAVAILABLE" }, { status: 503 });
  }
}
