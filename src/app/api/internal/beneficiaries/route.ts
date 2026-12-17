import { randomUUID } from "node:crypto";
import { BeneficiaryAgeBand, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
const familyInput = z.object({
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z.string().trim().min(7).max(40),
  guardian2Name: z.string().trim().min(2).max(120),
  guardian2Phone: z.string().trim().min(7).max(40),
  guardian3Name: z.string().trim().min(2).max(120).optional().or(z.literal("")),
  guardian3Phone: z.string().trim().min(7).max(40).optional().or(z.literal("")),
  locality: z.string().trim().min(2).max(120),
  householdSize: z.number().int().min(1).max(40).optional(),
  consent: z.literal(true),
  beneficiaries: z.array(z.object({
    name: z.string().trim().min(2).max(120),
    ageBand: z.nativeEnum(BeneficiaryAgeBand),
    gender: z.enum(["F", "M", "UNSPECIFIED"]).default("UNSPECIFIED"),
  })).min(1).max(20),
});
function fail(error: unknown) {
  if (error instanceof AuthorizationError) return NextResponse.json({error:error.message},{status:error.message==="UNAUTHENTICATED"?401:403});
  if (error instanceof InvalidJsonBodyError) return NextResponse.json({error:"INVALID_JSON"},{status:400});
  if (error instanceof z.ZodError) return NextResponse.json({error:"VALIDATION_ERROR",details:error.flatten()},{status:400});
  return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
const ref=(prefix:string)=>"SOATY-"+prefix+"-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();

export async function GET(request:Request) {
  try {
    await requirePermission("beneficiaries:read");
    const params=new URL(request.url).searchParams;
    const q=(params.get("q")??"").trim().slice(0,100);
    const page=Number(params.get("page")??"1");
    if(!Number.isSafeInteger(page)||page<1) return NextResponse.json({error:"INVALID_PAGE"},{status:400});
    const where:Prisma.BeneficiaryFamilyWhereInput=q?{OR:[
      {reference:{contains:q,mode:"insensitive"}},{guardianName:{contains:q,mode:"insensitive"}},
      {beneficiaries:{some:{OR:[{reference:{contains:q,mode:"insensitive"}},{name:{contains:q,mode:"insensitive"}}]}}},
      {guardianPhone:{contains:q,mode:"insensitive"}},{guardian2Name:{contains:q,mode:"insensitive"}},{guardian2Phone:{contains:q,mode:"insensitive"}},{guardian3Name:{contains:q,mode:"insensitive"}},{guardian3Phone:{contains:q,mode:"insensitive"}},{locality:{contains:q,mode:"insensitive"}}
    ]}:{};
    const [total, families]=await Promise.all([
      prisma.beneficiaryFamily.count({where}),
      prisma.beneficiaryFamily.findMany({where,orderBy:{createdAt:"desc"},skip:(page-1)*20,take:20,
        select:{id:true,reference:true,guardianName:true,guardianPhone:true,guardian2Name:true,guardian2Phone:true,guardian3Name:true,guardian3Phone:true,locality:true,householdSize:true,consentAt:true,active:true,createdAt:true,
          beneficiaries:{select:{id:true,reference:true,name:true,ageBand:true,gender:true,active:true,photoMimeType:true,photoConsentAt:true,createdAt:true}}}})
    ]);
    return NextResponse.json({families,page,pageSize:20,total,totalPages:Math.max(1,Math.ceil(total/20))},
      {headers:{"Cache-Control":"private, no-store"}});
  } catch(error){return fail(error);}
}

export async function POST(request:Request) {
  try {
    const actor=await requirePermission("beneficiaries:manage");
    const input=familyInput.parse(await parseJsonBody(request));
    const created=await prisma.$transaction(async tx=>{
      const family=await tx.beneficiaryFamily.create({data:{
        reference:ref("FAM"),guardianName:input.guardianName,guardianPhone:input.guardianPhone,
        guardian2Name:input.guardian2Name||null,guardian2Phone:input.guardian2Phone||null,
        guardian3Name:input.guardian3Name||null,guardian3Phone:input.guardian3Phone||null,
        locality:input.locality,householdSize:input.householdSize??null,consentAt:new Date()
      }});
      const children=await Promise.all(input.beneficiaries.map(item=>tx.beneficiary.create({data:{
        reference:ref("BEN"),name:item.name,familyId:family.id,ageBand:item.ageBand,
        gender:item.gender==="UNSPECIFIED"?null:item.gender
      }})));
      await tx.auditLog.create({data:{action:"CREATE",entityType:"BeneficiaryFamily",entityId:family.id,actorId:actor.id,
        after:{reference:family.reference,locality:family.locality,beneficiaryCount:children.length,consentAt:family.consentAt.toISOString()}}});
      for(const child of children) await tx.auditLog.create({data:{action:"CREATE",entityType:"Beneficiary",entityId:child.id,actorId:actor.id,
        after:{reference:child.reference,name:child.name,familyId:family.id,ageBand:child.ageBand}}});
      return {...family,beneficiaries:children};
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    return NextResponse.json({family:created},{status:201});
  } catch(error){return fail(error);}
}

export async function PATCH(request:Request) {
  try {
    const actor=await requirePermission("beneficiaries:manage");
    const input=z.union([
      z.object({id:z.string().min(1).max(64),active:z.boolean()}),
      z.object({beneficiaryId:z.string().min(1).max(64),active:z.boolean()})
    ]).parse(await parseJsonBody(request));
    if("beneficiaryId" in input){
      const beneficiary=await prisma.$transaction(async tx=>{
        const before=await tx.beneficiary.findUnique({where:{id:input.beneficiaryId},include:{family:true}});
        if(!before)return null;
        if(input.active&&!before.family.active)throw new Error("FAMILY_INACTIVE");
        const after=await tx.beneficiary.update({where:{id:input.beneficiaryId},data:{active:input.active}});
        await tx.auditLog.create({data:{action:"UPDATE",entityType:"Beneficiary",entityId:after.id,actorId:actor.id,
          before:{active:before.active},after:{active:after.active,familyId:before.familyId}}});
        return after;
      });
      if(!beneficiary)return NextResponse.json({error:"BENEFICIARY_NOT_FOUND"},{status:404});
      return NextResponse.json({beneficiary});
    }
    const family=await prisma.$transaction(async tx=>{
      const before=await tx.beneficiaryFamily.findUnique({where:{id:input.id}});
      if(!before)return null;
      const after=await tx.beneficiaryFamily.update({where:{id:input.id},data:{active:input.active}});
      if(!input.active)await tx.beneficiary.updateMany({where:{familyId:input.id},data:{active:false}});
      await tx.auditLog.create({data:{action:"UPDATE",entityType:"BeneficiaryFamily",entityId:after.id,actorId:actor.id,
        before:{active:before.active},after:{active:after.active,childrenDeactivated:!input.active}}});
      return after;
    });
    if(!family)return NextResponse.json({error:"FAMILY_NOT_FOUND"},{status:404});
    return NextResponse.json({family});
  }catch(error){
    if(error instanceof Error&&error.message==="FAMILY_INACTIVE")return NextResponse.json({error:"FAMILY_INACTIVE"},{status:409});
    return fail(error);
  }
}
