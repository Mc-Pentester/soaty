import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { InvalidJsonBodyError } from "@/lib/request-json";
import { canSyncOfflineDraft, permittedOfflineDraftTypes } from "@/lib/offline/server-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const operationSchema = z.object({
  idempotencyKey: z.string().uuid(),
  draftId: z.string().uuid(),
  type: z.enum(["donation.draft", "campaign.draft", "beneficiary.draft"]),
  baseVersion: z.number().int().min(0).max(2_147_483_646),
  ciphertext: z.string().min(1).max(1_000_000),
  iv: z.string().min(1).max(256),
  keyVersion: z.number().int().min(1).max(2_147_483_647),
}).strict();

const bodySchema = z.object({
  operations: z.array(operationSchema).min(1).max(10),
}).strict();

type SyncResponse =
  | { status: "SYNCED"; draftId: string; version: number; updatedAt: string }
  | { status: "CONFLICT"; draftId: string; currentVersion: number }
  | { status: "REPLAYED"; draftId: string; original: Record<string, unknown> }
  | { status: "FORBIDDEN"; draftId: string };

class SyncRequestError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

function payloadHash(operation: z.infer<typeof operationSchema>): string {
  return createHash("sha256").update(JSON.stringify(operation)).digest("hex");
}

function fail(error: unknown) {
  if (error instanceof SyncRequestError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  if (error instanceof InvalidJsonBodyError) {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  if (error instanceof z.ZodError) {
    return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  }
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

async function authenticatedUserId(): Promise<string> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) throw new SyncRequestError(401, "UNAUTHENTICATED");
  return userId;
}

async function processOperation(
  userId: string,
  operation: z.infer<typeof operationSchema>,
): Promise<SyncResponse> {
  const hash = payloadHash(operation);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx): Promise<SyncResponse> => {
        // Re-read the account inside the same transaction as the write. JWT role
        // claims and client-supplied owner IDs are never authorization sources.
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true, role: true, active: true },
        });
        if (!user?.active) throw new SyncRequestError(403, "ACCOUNT_INACTIVE");
        if (!canSyncOfflineDraft(user.role, operation.type)) {
          return { status: "FORBIDDEN", draftId: operation.draftId };
        }

        const prior = await tx.offlineSyncReceipt.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey: operation.idempotencyKey } },
        });
        if (prior) {
          if (prior.payloadHash !== hash) throw new SyncRequestError(409, "IDEMPOTENCY_KEY_REUSED");
          return { status: "REPLAYED", draftId: operation.draftId, original: prior.result as unknown as Record<string, unknown> };
        }

        const existing = await tx.offlineDraft.findUnique({
          where: { userId_type_draftId: { userId, type: operation.type, draftId: operation.draftId } },
        });
        const currentVersion = existing?.version ?? 0;

        if (currentVersion !== operation.baseVersion) {
          const result = { status: "CONFLICT" as const, draftId: operation.draftId, currentVersion };
          await tx.offlineSyncReceipt.create({
            data: { userId, idempotencyKey: operation.idempotencyKey, payloadHash: hash, result },
          });
          return result;
        }

        const saved = existing
          ? await tx.offlineDraft.update({
              where: { id: existing.id },
              data: {
                ciphertext: operation.ciphertext,
                iv: operation.iv,
                keyVersion: operation.keyVersion,
                version: { increment: 1 },
              },
            })
          : await tx.offlineDraft.create({
              data: {
                userId,
                type: operation.type,
                draftId: operation.draftId,
                ciphertext: operation.ciphertext,
                iv: operation.iv,
                keyVersion: operation.keyVersion,
                version: 1,
              },
            });

        const result = {
          status: "SYNCED" as const,
          draftId: saved.draftId,
          version: saved.version,
          updatedAt: saved.updatedAt.toISOString(),
        };
        await tx.offlineSyncReceipt.create({
          data: { userId, idempotencyKey: operation.idempotencyKey, payloadHash: hash, result },
        });
        return result;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof SyncRequestError) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === "P2002" || error.code === "P2034")) {
        // A concurrent request may have committed the same idempotency key or
        // draft version. Re-read the receipt; otherwise retry to observe conflict.
        const prior = await prisma.offlineSyncReceipt.findUnique({
          where: { userId_idempotencyKey: { userId, idempotencyKey: operation.idempotencyKey } },
        });
        if (prior) {
          if (prior.payloadHash !== hash) throw new SyncRequestError(409, "IDEMPOTENCY_KEY_REUSED");
          return { status: "REPLAYED", draftId: operation.draftId, original: prior.result as Record<string, unknown> };
        }
        if (attempt === 2) throw error;
      } else {
        throw error;
      }
    }
  }
  throw new SyncRequestError(503, "SYNC_TEMPORARILY_UNAVAILABLE");
}

export async function POST(request: Request) {
  try {
    const userId = await authenticatedUserId();
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 2_500_000) {
      return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      throw new InvalidJsonBodyError();
    }
    const input = bodySchema.parse(parsedBody);
    const results: SyncResponse[] = [];
    for (const operation of input.operations) {
      results.push(await processOperation(userId, operation));
    }
    const hasForbidden = results.some((result) => result.status === "FORBIDDEN");
    return NextResponse.json({ results }, {
      status: hasForbidden ? 403 : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function GET(request: Request) {
  try {
    const userId = await authenticatedUserId();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, active: true },
    });
    if (!user?.active) throw new SyncRequestError(403, "ACCOUNT_INACTIVE");

    const params = new URL(request.url).searchParams;
    const sinceValue = params.get("since");
    const draftId = params.get("draftId");
    const since = sinceValue ? new Date(sinceValue) : undefined;
    if (draftId && !z.string().uuid().safeParse(draftId).success) {
      return NextResponse.json({ error: "INVALID_DRAFT_ID" }, { status: 400 });
    }
    if (sinceValue && (!since || Number.isNaN(since.getTime()))) {
      return NextResponse.json({ error: "INVALID_SINCE" }, { status: 400 });
    }

    const drafts = await prisma.offlineDraft.findMany({
      where: {
        userId,
        ...(draftId ? { draftId } : {}),
        type: { in: permittedOfflineDraftTypes(user.role) },
        ...(since ? { updatedAt: { gt: since } } : {}),
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: 100,
      select: {
        draftId: true, type: true, ciphertext: true, iv: true,
        keyVersion: true, version: true, updatedAt: true,
      },
    });
    return NextResponse.json({ drafts }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return fail(error);
  }
}
