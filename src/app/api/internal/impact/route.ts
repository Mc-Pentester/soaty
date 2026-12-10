import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
export const runtime="nodejs";
const ref=()=>"SOATY-IMP-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
function fail(e:unknown){
 if(e instanceof AuthorizationError)return NextResponse.json({error:e.message},{status:e.message==="UNAUTHENTICATED"?401:403});
 if(e instanceof InvalidJsonBodyError)return NextResponse.json({error:"INVALID_JSON"},{status:400});
 if(e instanceof z.ZodError)return NextResponse.json({error:"VALIDATION_ERROR",details:e.flatten()},{status:400});
 return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
export async function GET(){
 try{
  await requirePermission("impact:read");
  const assessments=await prisma.impactAssessment.findMany({orderBy:{assessedAt:"desc"},take:300,include:{program:{select:{title:true,type:true}}}});
  return NextResponse.json({assessments},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 try{
  const actor=await requirePermission("impact:manage");
  const v=z.object({programId:z.string().min(1).max(64),indicator:z.string().trim().min(3).max(120),
   baselineValue:z.string().regex(/^-?\d{1,10}(?:\.\d{1,3})?$/).optional().or(z.literal("")),
   currentValue:z.string().regex(/^-?\d{1,10}(?:\.\d{1,3})?$/),unit:z.string().trim().min(1).max(40),
   notes:z.string().trim().max(500).optional(),assessedAt:z.string().datetime().optional()}).parse(await parseJsonBody(request));
  const program=await prisma.humanitarianProgram.findUnique({where:{id:v.programId}});
  if(!program||!["ACTIVE","COMPLETED"].includes(program.status))return NextResponse.json({error:"PROGRAM_UNAVAILABLE"},{status:409});
  const row=await prisma.$transaction(async tx=>{
   const assessment=await tx.impactAssessment.create({data:{reference:ref(),programId:v.programId,indicator:v.indicator,
    baselineValue:v.baselineValue?new Prisma.Decimal(v.baselineValue):null,currentValue:new Prisma.Decimal(v.currentValue),
    unit:v.unit,notes:v.notes||null,assessedAt:v.assessedAt?new Date(v.assessedAt):new Date(),recordedById:actor.id}});
   await tx.auditLog.create({data:{action:"CREATE",entityType:"ImpactAssessment",entityId:assessment.id,actorId:actor.id,
    after:{reference:assessment.reference,programId:assessment.programId,indicator:assessment.indicator,
     baselineValue:v.baselineValue||null,currentValue:v.currentValue,unit:assessment.unit}}});
   return assessment;
  });
  return NextResponse.json({assessment:row},{status:201});
 }catch(e){return fail(e);}
}
