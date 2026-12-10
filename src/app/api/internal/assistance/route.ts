import { randomUUID } from "node:crypto";
import { AssistanceType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
export const runtime="nodejs";
const ref=()=>"SOATY-AID-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
function fail(e:unknown){
 if(e instanceof AuthorizationError)return NextResponse.json({error:e.message},{status:e.message==="UNAUTHENTICATED"?401:403});
 if(e instanceof InvalidJsonBodyError)return NextResponse.json({error:"INVALID_JSON"},{status:400});
 if(e instanceof z.ZodError)return NextResponse.json({error:"VALIDATION_ERROR",details:e.flatten()},{status:400});
 return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
export async function GET(){
 try{
  const actor=await requirePermission("assistance:read");
  const distributions=await prisma.assistanceDistribution.findMany({orderBy:{distributedAt:"desc"},take:300,
   include:{program:{select:{title:true,type:true}},enrollment:{select:{reference:true,beneficiary:{select:{reference:true,ageBand:true,family:{select:{reference:true,locality:true}}}}}}}});
  const visibleDistributions=actor.role==="TREASURER"?distributions.map(({enrollment,...row})=>({...row,enrollment:{...enrollment,beneficiary:{reference:"Masqué",ageBand:"",family:{reference:"Masqué",locality:"Masquée"}}}})):distributions;
  return NextResponse.json({distributions:visibleDistributions},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 try{
  const actor=await requirePermission("assistance:manage");
  const v=z.object({enrollmentId:z.string().min(1).max(64),type:z.nativeEnum(AssistanceType),
   description:z.string().trim().min(3).max(500),quantity:z.string().regex(/^\d{1,9}(?:\.\d{1,3})?$/),
   unit:z.string().trim().min(1).max(40),distributedAt:z.string().datetime().optional()}).parse(await parseJsonBody(request));
  if(Number(v.quantity)<=0)return NextResponse.json({error:"INVALID_QUANTITY"},{status:400});
  const distribution=await prisma.$transaction(async tx=>{
   const enrollment=await tx.programEnrollment.findUnique({where:{id:v.enrollmentId},include:{program:true,beneficiary:{include:{family:true}}}});
   if(!enrollment||enrollment.status!=="ACTIVE"||enrollment.program.status!=="ACTIVE"||!enrollment.beneficiary.active||!enrollment.beneficiary.family.active)
    throw new Error("ENROLLMENT_UNAVAILABLE");
   const row=await tx.assistanceDistribution.create({data:{reference:ref(),enrollmentId:enrollment.id,programId:enrollment.programId,
    type:v.type,description:v.description,quantity:new Prisma.Decimal(v.quantity),unit:v.unit,
    distributedAt:v.distributedAt?new Date(v.distributedAt):new Date(),recordedById:actor.id}});
   await tx.auditLog.create({data:{action:"CREATE",entityType:"AssistanceDistribution",entityId:row.id,actorId:actor.id,
    after:{reference:row.reference,enrollmentId:row.enrollmentId,programId:row.programId,type:row.type,quantity:v.quantity,unit:row.unit}}});
   return row;
  });
  return NextResponse.json({distribution},{status:201});
 }catch(e){
  if(e instanceof Error&&e.message==="ENROLLMENT_UNAVAILABLE")return NextResponse.json({error:e.message},{status:409});
  return fail(e);
 }
}
