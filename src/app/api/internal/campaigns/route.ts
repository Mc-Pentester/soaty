import { NextResponse } from "next/server";
import { Prisma, Currency, type Campaign } from "@prisma/client";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { hasPermission } from "@/lib/permissions";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const amount = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform((v) => {
  const [whole, fraction = ""] = v.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}).refine((v) => v > 0n);
const campaignFields = z.object({
  title:z.string().trim().min(3).max(140),
  description:z.string().trim().min(10).max(4000),
  targetAmount:amount,
  targetCurrency:z.nativeEnum(Currency),
  startsAt:z.string().datetime().nullable().optional(),
  endsAt:z.string().datetime().nullable().optional(),
});
const createSchema = campaignFields.refine(v=>!v.startsAt||!v.endsAt||new Date(v.endsAt)>new Date(v.startsAt));
const updateSchema = campaignFields.partial().extend({id:z.string().min(1).max(64),active:z.boolean().optional()})
  .refine(v=>Object.keys(v).some(k=>k!=="id"));
const serialize = (c:Campaign) => ({...c,targetMinor:c.targetMinor.toString()});
function fail(e:unknown) {
  if(e instanceof AuthorizationError) return NextResponse.json({error:e.message},{status:e.message==="UNAUTHENTICATED"?401:403});
  if(e instanceof InvalidJsonBodyError) return NextResponse.json({error:"INVALID_JSON"},{status:400});
  if(e instanceof z.ZodError) return NextResponse.json({error:"VALIDATION_ERROR",details:e.flatten()},{status:400});
  return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
export async function GET() {
  try {
    const actor = await requirePermission("campaigns:read");
    const canManage = hasPermission(actor.role, "campaigns:manage");
    const rows=await prisma.campaign.findMany({where: canManage ? {} : { active: true }, orderBy:[{createdAt:"desc"},{id:"asc"}]});
    return NextResponse.json({campaigns:rows.map(serialize)});
  } catch(e) { return fail(e); }
}
export async function POST(request:Request) {
  try {
    const actor=await requirePermission("campaigns:manage");
    const v=createSchema.parse(await parseJsonBody(request));
    const row=await prisma.$transaction(async tx=>{
      const c=await tx.campaign.create({data:{title:v.title,description:v.description,targetMinor:v.targetAmount,targetCurrency:v.targetCurrency,startsAt:v.startsAt?new Date(v.startsAt):null,endsAt:v.endsAt?new Date(v.endsAt):null}});
      await tx.auditLog.create({data:{action:"CREATE",entityType:"Campaign",entityId:c.id,campaignId:c.id,actorId:actor.id,after:{title:c.title,targetMinor:c.targetMinor.toString(),targetCurrency:c.targetCurrency,active:c.active}}});
      return c;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    return NextResponse.json({campaign:serialize(row)},{status:201});
  } catch(e) { return fail(e); }
}
export async function PATCH(request:Request) {
  try {
    const actor=await requirePermission("campaigns:manage");
    const v=updateSchema.parse(await parseJsonBody(request));
    const row=await prisma.$transaction(async tx=>{
      const before=await tx.campaign.findUnique({where:{id:v.id}});
      if(!before) return null;
      const starts=v.startsAt===undefined?before.startsAt:v.startsAt?new Date(v.startsAt):null;
      const ends=v.endsAt===undefined?before.endsAt:v.endsAt?new Date(v.endsAt):null;
      if(starts&&ends&&ends<=starts) throw new Error("INVALID_DATE_RANGE");
      const after=await tx.campaign.update({where:{id:v.id},data:{
        ...(v.title!==undefined?{title:v.title}:{}),...(v.description!==undefined?{description:v.description}:{}),
        ...(v.targetAmount!==undefined?{targetMinor:v.targetAmount}:{}),...(v.targetCurrency!==undefined?{targetCurrency:v.targetCurrency}:{}),
        ...(v.startsAt!==undefined?{startsAt:starts}:{}),...(v.endsAt!==undefined?{endsAt:ends}:{}),...(v.active!==undefined?{active:v.active}:{})
      }});
      await tx.auditLog.create({data:{action:"UPDATE",entityType:"Campaign",entityId:after.id,campaignId:after.id,actorId:actor.id,
        before:{title:before.title,description:before.description,targetMinor:before.targetMinor.toString(),targetCurrency:before.targetCurrency,active:before.active},
        after:{title:after.title,description:after.description,targetMinor:after.targetMinor.toString(),targetCurrency:after.targetCurrency,active:after.active}}});
      return after;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    if(!row) return NextResponse.json({error:"CAMPAIGN_NOT_FOUND"},{status:404});
    return NextResponse.json({campaign:serialize(row)});
  } catch(e) {
    if(e instanceof Error&&e.message==="INVALID_DATE_RANGE") return NextResponse.json({error:"INVALID_DATE_RANGE"},{status:400});
    return fail(e);
  }
}
