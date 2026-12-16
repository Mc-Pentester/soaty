import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const schema = z.object({
  action: z.enum(["submit", "request_changes", "reject", "approve", "publish", "suspend", "resume", "complete", "archive", "feature", "unfeature"]),
  reason: z.string().trim().max(500).optional(),
}).superRefine((value, ctx) => {
  if (["request_changes", "reject"].includes(value.action) && !value.reason?.trim()) {
    ctx.addIssue({ code: "custom", path: ["reason"], message: "A reason is required for this decision." });
  }
});
const permission = {
  submit: "campaigns:submit",
  request_changes: "campaigns:approve",
  reject: "campaigns:approve",
  approve: "campaigns:approve",
  publish: "campaigns:publish",
  suspend: "campaigns:suspend",
  resume: "campaigns:publish",
  complete: "campaigns:publish",
  archive: "campaigns:archive",
  feature: "campaigns:feature",
  unfeature: "campaigns:feature",
} as const;
function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message === "UNAUTHENTICATED" ? 401 : 403 });
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  if (error instanceof z.ZodError) return NextResponse.json({ error: "VALIDATION_ERROR", details: error.flatten() }, { status: 400 });
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = schema.parse(await parseJsonBody(request));
    const actor = await requirePermission(permission[body.action]);
    const campaign = await prisma.$transaction(async tx => {
      const before = await tx.campaign.findUnique({ where: { id } });
      if (!before) return null;
      if (body.action === "submit" && actor.role === "PROJECT_MANAGER" && before.createdById !== actor.id) {
        throw new Error("CAMPAIGN_NOT_OWNED");
      }
      const now = new Date();
      let status = before.status;
      let active = before.active;
      let featured = before.featured;
      const timestamps: Prisma.CampaignUpdateInput = {};
      switch (body.action) {
        case "submit":
          if (before.status !== "DRAFT" && before.status !== "CHANGES_REQUESTED") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "PENDING_APPROVAL"; timestamps.submittedAt = now; timestamps.rejectionReason = null; break;
        case "request_changes":
          if (before.status !== "PENDING_APPROVAL") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "CHANGES_REQUESTED"; timestamps.rejectionReason = body.reason!.trim(); break;
        case "reject":
          if (before.status !== "PENDING_APPROVAL") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "REJECTED"; active = false; timestamps.rejectionReason = body.reason!.trim(); break;
        case "approve":
          if (before.status !== "PENDING_APPROVAL") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "APPROVED"; timestamps.approvedAt = now; break;
        case "publish":
          if (before.status !== "APPROVED") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "PUBLISHED"; active = true; timestamps.publishedAt = now; break;
        case "suspend":
          if (before.status !== "PUBLISHED") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "SUSPENDED"; active = false; timestamps.suspendedAt = now; break;
        case "resume":
          if (before.status !== "SUSPENDED" || !before.approvedAt) throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "PUBLISHED"; active = true; timestamps.publishedAt = now; break;
        case "complete":
          if (before.status !== "PUBLISHED") throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "COMPLETED"; active = false; timestamps.completedAt = now; break;
        case "archive":
          if (!new Set<string>(["COMPLETED", "SUSPENDED", "APPROVED"]).has(before.status)) throw new Error("INVALID_CAMPAIGN_TRANSITION");
          status = "ARCHIVED"; active = false; featured = false; timestamps.archivedAt = now; break;
        case "feature":
          if (before.status !== "PUBLISHED") throw new Error("CAMPAIGN_MUST_BE_PUBLISHED");
          featured = true; break;
        case "unfeature":
          featured = false; break;
      }
      const after = await tx.campaign.update({ where: { id }, data: { status, active, featured, ...timestamps } });
      await tx.auditLog.create({ data: {
        action: "UPDATE", entityType: "Campaign", entityId: id, campaignId: id, actorId: actor.id,
        reason: body.reason ?? body.action,
        before: { status: before.status, active: before.active, featured: before.featured },
        after: { status: after.status, active: after.active, featured: after.featured },
      } });
      return after;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!campaign) return NextResponse.json({ error: "CAMPAIGN_NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ campaign: { ...campaign, targetMinor: campaign.targetMinor.toString() } });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_CAMPAIGN_TRANSITION") return NextResponse.json({ error: "INVALID_CAMPAIGN_TRANSITION" }, { status: 409 });
    if (error instanceof Error && error.message === "CAMPAIGN_MUST_BE_PUBLISHED") return NextResponse.json({ error: "CAMPAIGN_MUST_BE_PUBLISHED" }, { status: 409 });
    if (error instanceof Error && error.message === "CAMPAIGN_NOT_OWNED") return NextResponse.json({ error: "CAMPAIGN_NOT_OWNED" }, { status: 403 });
    return fail(error);
  }
}
