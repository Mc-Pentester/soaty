import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requirePermission } from "@/lib/authorization";
import { InvalidJsonBodyError, parseJsonBody } from "@/lib/request-json";
import { prisma } from "@/lib/prisma";
export const runtime="nodejs";
const ref=()=>"SOATY-ENR-"+randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
function fail(e:unknown){
 if(e instanceof AuthorizationError)return NextResponse.json({error:e.message},{status:e.message==="UNAUTHENTICATED"?401:403});
 if(e instanceof InvalidJsonBodyError)return NextResponse.json({error:"INVALID_JSON"},{status:400});
 if(e instanceof z.ZodError)return NextResponse.json({error:"VALIDATION_ERROR",details:e.flatten()},{status:400});
 return NextResponse.json({error:"INTERNAL_ERROR"},{status:500});
}
export async function GET(){
 try{
  const actor=await requirePermission("programs:read");
  const enrollments=await prisma.programEnrollment.findMany({orderBy:{enrolledAt:"desc"},take:300,
   select:{id:true,reference:true,status:true,enrolledAt:true,program:{select:{id:true,title:true,type:true,status:true}},
    beneficiary:{select:{id:true,reference:true,name:true,ageBand:true,family:{select:{reference:true,locality:true}}}}}});
  const visibleEnrollments=actor.role==="TREASURER"?enrollments.map(enrollment=>({...enrollment,beneficiary:{reference:"Masqué",name:"Masqué",ageBand:"",family:{reference:"Masqué",locality:"Masquée"}}})):enrollments;
  return NextResponse.json({enrollments:visibleEnrollments},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return fail(e);}
}
export async function POST(request:Request){
 try{
  const actor=await requirePermission("beneficiaries:manage");
  const v=z.object({programId:z.string().min(1).max(64),beneficiaryId:z.string().min(1).max(64)}).parse(await parseJsonBody(request));
  const enrollment=await prisma.$transaction(async tx=>{
   const [program,beneficiary]=await Promise.all([
    tx.humanitarianProgram.findUnique({where:{id:v.programId}}),
    tx.beneficiary.findUnique({where:{id:v.beneficiaryId},include:{family:true}})
   ]);
   if(!program||program.status!=="ACTIVE")throw new Error("PROGRAM_NOT_ACTIVE");
   if(!beneficiary||!beneficiary.active||!beneficiary.family.active)throw new Error("BENEFICIARY_UNAVAILABLE");
   const row=await tx.programEnrollment.create({data:{reference:ref(),programId:program.id,beneficiaryId:beneficiary.id}});
   await tx.auditLog.create({data:{action:"CREATE",entityType:"ProgramEnrollment",entityId:row.id,actorId:actor.id,
    after:{reference:row.reference,programId:program.id,beneficiaryId:beneficiary.id}}});
   return row;
  });
  return NextResponse.json({enrollment},{status:201});
 }catch(e){
  if(e instanceof Error&&["PROGRAM_NOT_ACTIVE","BENEFICIARY_UNAVAILABLE"].includes(e.message))return NextResponse.json({error:e.message},{status:409});
  if(e&&typeof e==="object"&&"code" in e&&(e as {code?:string}).code==="P2002")return NextResponse.json({error:"ALREADY_ENROLLED"},{status:409});
  return fail(e);
 }
}
