import { randomUUID } from "node:crypto";
import { HumanitarianProgramStatus, HumanitarianProgramType, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
export const runtime="nodejs";
const fields=z.object({
 title:z.string().trim().min(3).max(140),type:z.nativeEnum(HumanitarianProgramType),
 description:z.string().trim().min(10).max(4000),locality:z.string().trim().min(2).max(120),
 startsAt:z.string().datetime().nullable().optional(),endsAt:z.string().datetime().nullable().optional()
}).refine(v=>!v.startsAt||!v.endsAt||new Date(v.endsAt)>new Date(v.startsAt));
function fail(e:unknown){
 if(e instanceof AuthorizationError)return NextResponse.json({error:e.message},{status:e.message==="UNAUTHENTICATED"?401:403});
 if(e instanceof InvalidJsonBodyError)return NextResponse.json({error:"INVALID_JSON"},{status:400});
 if(e instanceof z.ZodError)return NextResponse.json({error:"VALIDATION_ERROR",details:e.flatten()},{status:400});
 return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
const ref=()=>"SOATY-PRG-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
export async function GET(){
 try{
  await requirePermission("programs:read");
  const programs=await prisma.humanitarianProgram.findMany({orderBy:{createdAt:"desc"},take:200,
   include:{_count:{select:{enrollments:true,distributions:true,assessments:true}}}});
  return NextResponse.json({programs},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 try{
  const actor=await requirePermission("programs:manage");
  const v=fields.parse(await parseJsonBody(request));
  const program=await prisma.$transaction(async tx=>{
   const row=await tx.humanitarianProgram.create({data:{reference:ref(),title:v.title,type:v.type,description:v.description,
    locality:v.locality,startsAt:v.startsAt?new Date(v.startsAt):null,endsAt:v.endsAt?new Date(v.endsAt):null,status:"DRAFT"}});
   await tx.auditLog.create({data:{action:"CREATE",entityType:"HumanitarianProgram",entityId:row.id,actorId:actor.id,
    after:{reference:row.reference,title:row.title,type:row.type,status:row.status}}});
   return row;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  return NextResponse.json({program},{status:201});
 }catch(e){return fail(e);}
}
export async function PATCH(request:Request){
 try{
  const actor=await requirePermission("programs:manage");
  const v=z.object({id:z.string().min(1).max(64),status:z.nativeEnum(HumanitarianProgramStatus)}).parse(await parseJsonBody(request));
  const result=await prisma.$transaction(async tx=>{
   const before=await tx.humanitarianProgram.findUnique({where:{id:v.id}});
   if(!before)return null;
   const allowed:Record<string,string[]>={DRAFT:["ACTIVE","ARCHIVED"],ACTIVE:["PAUSED","COMPLETED","ARCHIVED"],PAUSED:["ACTIVE","ARCHIVED"],COMPLETED:["ARCHIVED"],ARCHIVED:[]};
   if(!allowed[before.status].includes(v.status))throw new Error("INVALID_PROGRAM_TRANSITION");
   const after=await tx.humanitarianProgram.update({where:{id:v.id},data:{status:v.status}});
   await tx.auditLog.create({data:{action:"UPDATE",entityType:"HumanitarianProgram",entityId:after.id,actorId:actor.id,
    before:{status:before.status},after:{status:after.status}}});
   return after;
  });
  if(!result)return NextResponse.json({error:"PROGRAM_NOT_FOUND"},{status:404});
  return NextResponse.json({program:result});
 }catch(e){
  if(e instanceof Error&&e.message==="INVALID_PROGRAM_TRANSITION")return NextResponse.json({error:"INVALID_PROGRAM_TRANSITION"},{status:409});
  return fail(e);
 }
}
