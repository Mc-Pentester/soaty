import { NextResponse } from "next/server";
import { Prisma, Currency, type Campaign } from "@prisma/client";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
import { canEditCampaign, canProjectManagerAccessCampaign } from "@/lib/campaign-workflow";

export const runtime = "nodejs";
const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((v) => {
  const [whole, fraction = ""] = v.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((v) => v > 0n);
const optionalUrl = z.string().url().max(2048).nullable().optional();
const campaignFields = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(280).nullable().optional(),
  description: z.string().trim().min(10).max(8000),
  category: z.string().trim().max(80).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  beneficiarySummary: z.string().trim().max(500).nullable().optional(),
  needs: z.array(z.string().trim().min(1).max(240)).max(20).optional(),
  objectives: z.array(z.string().trim().min(1).max(240)).max(20).optional(),
  milestones: z.array(z.string().trim().min(1).max(240)).max(20).optional(),
  coverImageUrl: optionalUrl,
  galleryUrls: z.array(z.string().url().max(2048)).max(12).optional(),
  targetAmount: amount,
  targetCurrency: z.nativeEnum(Currency),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});
const createSchema = campaignFields.refine(v => !v.startsAt || !v.endsAt || new Date(v.endsAt) > new Date(v.startsAt));
const updateSchema = campaignFields.partial().extend({ id: z.string().min(1).max(64) })
  .refine(v => Object.keys(v).some(k => k !== "id"));
const serialize = (c: Campaign) => ({ ...c, targetMinor: c.targetMinor.toString() });
const slugify = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "campagne";

function fail(e: unknown) {
  if (e instanceof AuthorizationError) return NextResponse.json({ error: e.message }, { status: e.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (e instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (e instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: e.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}
export async function GET() {
  try {
    const actor = await requirePermission("campaigns:read");
    const canReviewAll = hasPermission(actor.role, "campaigns:approve");
    const where = canReviewAll
      ? {}
      : hasPermission(actor.role, "campaigns:manage")
        ? { createdById: actor.id }
        : { status: "PUBLISHED" as const, active: true };
    const rows = await prisma.campaign.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    return NextResponse.json({
      campaigns: rows.map(serialize),
      permissions: {
        canManage: hasPermission(actor.role, "campaigns:manage"),
        canSubmit: hasPermission(actor.role, "campaigns:submit"),
        canApprove: hasPermission(actor.role, "campaigns:approve"),
        canPublish: hasPermission(actor.role, "campaigns:publish"),
        canSuspend: hasPermission(actor.role, "campaigns:suspend"),
        canArchive: hasPermission(actor.role, "campaigns:archive"),
        canFeature: hasPermission(actor.role, "campaigns:feature"),
        canReport: actor.role === "ADMIN" || actor.role === "TREASURER",
      },
    });
  } catch (e) { return fail(e); }
}
export async function POST(request: Request) {
  try {
    const actor = await requirePermission("campaigns:manage");
    const v = createSchema.parse(await parseJsonBody(request));
    const row = await prisma.$transaction(async tx => {
      const created = await tx.campaign.create({ data: {
        title: v.title, summary: v.summary ?? null, description: v.description, category: v.category ?? null,
        location: v.location ?? null, beneficiarySummary: v.beneficiarySummary ?? null,
        needs: v.needs ?? [], objectives: v.objectives ?? [], milestones: v.milestones ?? [],
        coverImageUrl: v.coverImageUrl ?? null, galleryUrls: v.galleryUrls ?? [], targetMinor: v.targetAmount, targetCurrency: v.targetCurrency,
        startsAt: v.startsAt ? new Date(v.startsAt) : null, endsAt: v.endsAt ? new Date(v.endsAt) : null,
        status: "DRAFT", active: false, createdById: actor.id,
      } });
      const campaign = await tx.campaign.update({ where: { id: created.id }, data: { slug: slugify(v.title) + "-" + created.id.slice(-6) } });
      await tx.auditLog.create({ data: { action: "CREATE", entityType: "Campaign", entityId: campaign.id, campaignId: campaign.id, actorId: actor.id,
        after: { title: campaign.title, status: campaign.status, targetMinor: campaign.targetMinor.toString(), targetCurrency: campaign.targetCurrency } } });
      return campaign;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ campaign: serialize(row) }, { status: 201 });
  } catch (e) { return fail(e); }
}
export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("campaigns:manage");
    const v = updateSchema.parse(await parseJsonBody(request));
    const row = await prisma.$transaction(async tx => {
      const before = await tx.campaign.findUnique({ where: { id: v.id } });
      if (!before) return null;
      if (actor.role === "PROJECT_MANAGER" && !canProjectManagerAccessCampaign(before.createdById, actor.id)) throw new Error("CAMPAIGN_NOT_OWNED");
      if (!canEditCampaign(before.status)) throw new Error("CAMPAIGN_NOT_EDITABLE");
      const starts = v.startsAt === undefined ? before.startsAt : v.startsAt ? new Date(v.startsAt) : null;
      const ends = v.endsAt === undefined ? before.endsAt : v.endsAt ? new Date(v.endsAt) : null;
      if (starts && ends && ends <= starts) throw new Error("INVALID_DATE_RANGE");
      const after = await tx.campaign.update({ where: { id: v.id }, data: {
        ...(v.title !== undefined ? { title: v.title, slug: slugify(v.title) + "-" + before.id.slice(-6) } : {}),
        ...(v.summary !== undefined ? { summary: v.summary } : {}),
        ...(v.description !== undefined ? { description: v.description } : {}),
        ...(v.category !== undefined ? { category: v.category } : {}),
        ...(v.location !== undefined ? { location: v.location } : {}),
        ...(v.beneficiarySummary !== undefined ? { beneficiarySummary: v.beneficiarySummary } : {}),
        ...(v.needs !== undefined ? { needs: v.needs } : {}),
        ...(v.objectives !== undefined ? { objectives: v.objectives } : {}),
        ...(v.milestones !== undefined ? { milestones: v.milestones } : {}),
        ...(v.coverImageUrl !== undefined ? { coverImageUrl: v.coverImageUrl } : {}),
        ...(v.galleryUrls !== undefined ? { galleryUrls: v.galleryUrls } : {}),
        ...(v.targetAmount !== undefined ? { targetMinor: v.targetAmount } : {}),
        ...(v.targetCurrency !== undefined ? { targetCurrency: v.targetCurrency } : {}),
        ...(v.startsAt !== undefined ? { startsAt: starts } : {}),
        ...(v.endsAt !== undefined ? { endsAt: ends } : {}),
      } });
      await tx.auditLog.create({ data: { action: "UPDATE", entityType: "Campaign", entityId: after.id, campaignId: after.id, actorId: actor.id,
        before: { title: before.title, status: before.status, targetMinor: before.targetMinor.toString(), targetCurrency: before.targetCurrency },
        after: { title: after.title, status: after.status, targetMinor: after.targetMinor.toString(), targetCurrency: after.targetCurrency } } });
      return after;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!row) return NextResponse.json({ error: "CAMPAIGN_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ campaign: serialize(row) });
  } catch (e) {
    if (e instanceof Error && e.message === "CAMPAIGN_NOT_EDITABLE") return NextResponse.json({ error: "CAMPAIGN_NOT_EDITABLE" }, { status: 409 });
    if (e instanceof Error && e.message === "CAMPAIGN_NOT_OWNED") return NextResponse.json({ error: "CAMPAIGN_NOT_OWNED" }, { status: 403 });
    if (e instanceof Error && e.message === "INVALID_DATE_RANGE") return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
    return fail(e);
  }
}
