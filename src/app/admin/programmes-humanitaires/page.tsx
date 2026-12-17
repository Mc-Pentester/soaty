"use client";
import {useCallback,useEffect,useState} from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
type Program={id:string;reference:string;title:string;type:string;description:string;locality:string;status:string;_count:{enrollments:number;distributions:number;assessments:number}};
type Family={id:string;reference:string;beneficiaries:{id:string;reference:string;name:string;active:boolean}[]};
type Enrollment={id:string;reference:string;status:string;program:{id:string;title:string;type:string;status:string};beneficiary:{id:string;reference:string;name:string;ageBand:string;family:{reference:string;locality:string}}};
const field={padding:"10px 12px",border:"1px solid #ccd8cf",borderRadius:8,font:"inherit",width:"100%"} as const;
export default function ProgramsPage(){
 const searchParams=useSearchParams();
 const lang=resolveUiLanguage(searchParams.get("lang"));
 const t=(value:string)=>adminFormText(lang,value);
 const [programs,setPrograms]=useState<Program[]>([]),[families,setFamilies]=useState<Family[]>([]),[enrollments,setEnrollments]=useState<Enrollment[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [beneficiarySearch,setBeneficiarySearch]=useState("");
 const [title,setTitle]=useState(""),[type,setType]=useState("EDUCATION"),[description,setDescription]=useState(""),[locality,setLocality]=useState(""),[programId,setProgramId]=useState(""),[beneficiaryId,setBeneficiaryId]=useState("");
 const load=useCallback(async()=>{const [p,b,e]=await Promise.all([fetch("/api/internal/programs",{cache:"no-store"}),fetch("/api/internal/beneficiaries",{cache:"no-store"}),fetch("/api/internal/program-enrollments",{cache:"no-store"})]);const [pd,bd,ed]=await Promise.all([p.json(),b.json(),e.json()]);if(!p.ok)throw Error("Accès ou chargement impossible.");setPrograms(pd.programs??[]);setFamilies(bd.families??[]);setEnrollments(ed.enrollments??[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await fetch("/api/internal/programs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,type,description,locality})});if(!r.ok)throw Error("Création impossible");setTitle("");setDescription("");setLocality("");await load();}catch(e){setError(e instanceof Error?e.message:"Erreur");}finally{setBusy(false);}}
 async function status(p:Program,s:string){const r=await fetch("/api/internal/programs",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:p.id,status:s})});if(!r.ok){setError("Changement de statut impossible.");return;}await load();}
 async function enroll(e:React.FormEvent){e.preventDefault();const r=await fetch("/api/internal/program-enrollments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({programId,beneficiaryId})});const d=await r.json();if(!r.ok){setError(d.error==="ALREADY_ENROLLED"?"Ce bénéficiaire est déjà inscrit.":"Inscription impossible.");return;}setProgramId("");setBeneficiaryId("");await load();}
 const children=families.flatMap(f=>f.beneficiaries.filter(b=>b.active).map(b=>({...b,family:f.reference}))).filter(b=>!beneficiarySearch.trim()||`${b.name} ${b.reference}`.toLocaleLowerCase().includes(beneficiarySearch.trim().toLocaleLowerCase()));
 return <main><h1>{t("Programmes humanitaires")}</h1><p>{t("Créez et suivez les programmes scolaires, alimentaires, sanitaires et généraux.")}</p>{error&&<p role="alert">{error}</p>}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginBottom:22}}><h2>{t("Nouveau programme")}</h2><form onSubmit={create} style={{display:"grid",gap:10,maxWidth:650}}>
 <label>{t("Nom")}<input required minLength={3} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)} style={field}/></label>
 <label>{t("Catégorie")}<select value={type} onChange={e=>setType(e.target.value)} style={field}><option value="EDUCATION">{t("Scolaire")}</option><option value="FOOD">{t("Alimentaire")}</option><option value="HEALTH">{t("Sanitaire")}</option><option value="GENERAL">{t("Général")}</option></select></label>
 <label>{t("Description")}<textarea required minLength={10} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} style={field}/></label>
 <label>{t("Localité")}<input required minLength={2} value={locality} onChange={e=>setLocality(e.target.value)} style={field}/></label><button disabled={busy}>{t("Créer en brouillon")}</button></form></section>
 <h2>{t("Programmes")}</h2>{programs.map(p=><article key={p.id} style={{background:"white",padding:16,border:"1px solid #e2eae4",borderRadius:10,marginBottom:10}}><strong>{p.title}</strong> · {p.type} · {p.locality}<p>{p.reference} · {p.status} · {p._count.enrollments} inscriptions · {p._count.distributions} aides · {p._count.assessments} évaluations</p><p>{p.description}</p>
 {p.status==="DRAFT"&&<button onClick={()=>void status(p,"ACTIVE")}>{t("Activer")}</button>} {p.status==="ACTIVE"&&<><button onClick={()=>void status(p,"PAUSED")}>{t("Mettre en pause")}</button> <button onClick={()=>void status(p,"COMPLETED")}>{t("Terminer")}</button></>}{p.status==="PAUSED"&&<button onClick={()=>void status(p,"ACTIVE")}>Réactiver</button>}{p.status==="COMPLETED"&&<button onClick={()=>void status(p,"ARCHIVED")}>{t("Archiver")}</button>}</article>)}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginTop:22}}><h2>{t("Inscrire un bénéficiaire")}</h2><form onSubmit={enroll} style={{display:"grid",gap:10,maxWidth:650}}>
 <label>{t("Programme")}<select required value={programId} onChange={e=>setProgramId(e.target.value)} style={field}><option value="">{t("Choisir")}</option>{programs.filter(p=>p.status==="ACTIVE").map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
 <label>Rechercher l’enfant par nom ou code<input value={beneficiarySearch} onChange={e=>setBeneficiarySearch(e.target.value)} placeholder="Nom de l’enfant ou code bénéficiaire" style={field}/></label>
 <label>{t("Bénéficiaire (enfant)")}<select required value={beneficiaryId} onChange={e=>setBeneficiaryId(e.target.value)} style={field}><option value="">{t("Choisir")}</option>{children.map(b=><option key={b.id} value={b.id}>{b.name || "Nom à compléter"} · {b.reference}</option>)}</select></label><button>{t("Enregistrer l’inscription")}</button></form></section>
 <h2>{t("Inscriptions récentes")}</h2>{enrollments.map(e=><p key={e.id}>{e.reference} · {e.program.title} · {e.beneficiary.name} · {e.beneficiary.reference} · {e.status}</p>)}
 </main>;
}
