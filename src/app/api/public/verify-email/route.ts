import { NextResponse } from "next/server";
import { hashVerificationToken } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const destination = new URL("/verifier-email", url.origin);
  if (token.length < 32 || token.length > 128) {
    destination.searchParams.set("status", "invalid");
    return NextResponse.redirect(destination);
  }

  try {
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashVerificationToken(token) },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!record) {
      destination.searchParams.set("status", "invalid");
      return NextResponse.redirect(destination);
    }
    if (record.expiresAt <= new Date()) {
      await prisma.emailVerificationToken.delete({ where: { id: record.id } });
      destination.searchParams.set("status", "expired");
      return NextResponse.redirect(destination);
    }

    const verified = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: record.userId, role: "MEMBER", emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.emailVerificationToken.deleteMany({ where: { userId: record.userId } });
      return result.count === 1;
    });
    destination.searchParams.set("status", verified ? "success" : "invalid");
    return NextResponse.redirect(destination);
  } catch {
    destination.searchParams.set("status", "error");
    return NextResponse.redirect(destination);
  }
}
