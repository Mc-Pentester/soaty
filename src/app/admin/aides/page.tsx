"use client";
import {useCallback,useEffect,useState} from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
type Enrollment={id:string;reference:string;status:string;program:{title:string;status:string};beneficiary:{reference:string;family:{locality:string}}};
type Distribution={id:string;reference:string;type:string;description:string;quantity:string;unit:string;distributedAt:string;program:{title:string};enrollment:{beneficiary:{reference:string;family:{locality:string}}}};
const field={padding:"10px 12px",border:"1px solid #ccd8cf",borderRadius:8,font:"inherit",width:"100%"} as const;
export default function AssistancePage(){
 const searchParams=useSearchParams();
 const lang=resolveUiLanguage(searchParams.get("lang"));
 const t=(value:string)=>adminFormText(lang,value);
 const [enrollments,setEnrollments]=useState<Enrollment[]>([]),[rows,setRows]=useState<Distribution[]>([]),[enrollmentId,setEnrollmentId]=useState(""),[type,setType]=useState("SCHOOL_KIT"),[description,setDescription]=useState(""),[quantity,setQuantity]=useState("1"),[unit,setUnit]=useState("unité"),[error,setError]=useState("");
 const load=useCallback(async()=>{const [a,b]=await Promise.all([fetch("/api/internal/program-enrollments",{cache:"no-store"}),fetch("/api/internal/assistance",{cache:"no-store"})]);const [ad,bd]=await Promise.all([a.json(),b.json()]);if(!a.ok||!b.ok)throw Error("Chargement impossible ou accès non autorisé.");setEnrollments(ad.enrollments??[]);setRows(bd.distributions??[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function submit(e:React.FormEvent){e.preventDefault();const r=await fetch("/api/internal/assistance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enrollmentId,type,description,quantity,unit})});if(!r.ok){setError("Enregistrement de l’aide impossible.");return;}setDescription("");await load();}
 return <main><h1>{t("Suivi des aides distribuées")}</h1><p>{t("Chaque distribution est rattachée à une inscription active et à un programme actif.")}</p>{error&&<p role="alert">{error}</p>}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginBottom:22}}><h2>{t("Enregistrer une aide")}</h2><form onSubmit={submit} style={{display:"grid",gap:10,maxWidth:650}}>
 <label>{t("Inscription")}<select required value={enrollmentId} onChange={e=>setEnrollmentId(e.target.value)} style={field}><option value="">{t("Choisir")}</option>{enrollments.filter(x=>x.status==="ACTIVE"&&x.program.status==="ACTIVE").map(x=><option key={x.id} value={x.id}>{x.program.title} · {x.beneficiary.reference} · {x.beneficiary.family.locality}</option>)}</select></label>
 <label>{t("Type")}<select value={type} onChange={e=>setType(e.target.value)} style={field}><option value="SCHOOL_KIT">{t("Kit scolaire")}</option><option value="FOOD_PACKAGE">{t("Aide alimentaire")}</option><option value="HEALTH_SUPPORT">{t("Aide sanitaire")}</option><option value="CASH_ASSISTANCE">{t("Aide financière")}</option><option value="OTHER">{t("Autre")}</option></select></label>
 <label>{t("Description")}<input required minLength={3} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} style={field}/></label>
 <label>{t("Quantité")}<input required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,3})?" value={quantity} onChange={e=>setQuantity(e.target.value)} style={field}/></label>
 <label>{t("Unité")}<input required maxLength={40} value={unit} onChange={e=>setUnit(e.target.value)} style={field}/></label><button>{t("Enregistrer la distribution")}</button></form></section>
 <h2>{t("Historique")}</h2>{rows.map(r=><article key={r.id} style={{background:"white",padding:14,border:"1px solid #e2eae4",borderRadius:10,marginBottom:8}}><strong>{r.reference}</strong> · {r.program.title}<p>{r.enrollment.beneficiary.reference} · {r.enrollment.beneficiary.family.locality}</p><p>{r.type} — {r.description} — {r.quantity} {r.unit}</p><small>{new Date(r.distributedAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</small></article>)}
 </main>;
}
