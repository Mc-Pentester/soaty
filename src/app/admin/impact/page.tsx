"use client";
import {useCallback,useEffect,useState} from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
type Program={id:string;title:string;status:string};type Assessment={id:string;reference:string;indicator:string;baselineValue:string|null;currentValue:string;unit:string;assessedAt:string;program:{title:string}};
const field={padding:"10px 12px",border:"1px solid #ccd8cf",borderRadius:8,font:"inherit",width:"100%"} as const;
export default function ImpactPage(){
 const searchParams=useSearchParams();
 const lang=resolveUiLanguage(searchParams.get("lang"));
 const t=(value:string)=>adminFormText(lang,value);
 const [programs,setPrograms]=useState<Program[]>([]),[rows,setRows]=useState<Assessment[]>([]),[programId,setProgramId]=useState(""),[indicator,setIndicator]=useState(""),[baselineValue,setBaselineValue]=useState(""),[currentValue,setCurrentValue]=useState(""),[unit,setUnit]=useState("personnes"),[error,setError]=useState("");
 const load=useCallback(async()=>{const [p,a]=await Promise.all([fetch("/api/internal/programs",{cache:"no-store"}),fetch("/api/internal/impact",{cache:"no-store"})]);const [pd,ad]=await Promise.all([p.json(),a.json()]);if(!p.ok||!a.ok)throw Error("Chargement impossible ou accès non autorisé.");setPrograms(pd.programs??[]);setRows(ad.assessments??[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function submit(e:React.FormEvent){e.preventDefault();const r=await fetch("/api/internal/impact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({programId,indicator,baselineValue,currentValue,unit})});if(!r.ok){setError("Évaluation impossible à enregistrer.");return;}setIndicator("");setBaselineValue("");setCurrentValue("");await load();}
 return <main><h1>{t("Résultats et impact")}</h1><p>{t("Suivez les indicateurs des programmes avec une valeur de référence et une valeur observée. N’enregistrez aucune information individuelle concernant un enfant.")}</p>{error&&<p role="alert">{error}</p>}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginBottom:22}}><h2>{t("Nouvelle évaluation")}</h2><form onSubmit={submit} style={{display:"grid",gap:10,maxWidth:650}}>
 <label>{t("Programme")}<select required value={programId} onChange={e=>setProgramId(e.target.value)} style={field}><option value="">{t("Choisir")}</option>{programs.filter(p=>["ACTIVE","COMPLETED"].includes(p.status)).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
 <label>{t("Indicateur")}<input required minLength={3} maxLength={120} value={indicator} onChange={e=>setIndicator(e.target.value)} placeholder="Ex. enfants ayant reçu un kit scolaire" style={field}/></label>
 <label>{t("Valeur initiale")}<input inputMode="decimal" value={baselineValue} onChange={e=>setBaselineValue(e.target.value)} style={field}/></label>
 <label>{t("Valeur actuelle")}<input required inputMode="decimal" value={currentValue} onChange={e=>setCurrentValue(e.target.value)} style={field}/></label>
 <label>{t("Unité")}<input required maxLength={40} value={unit} onChange={e=>setUnit(e.target.value)} style={field}/></label>
 <button>{t("Enregistrer l’évaluation")}</button></form></section>
 <h2>{t("Historique des évaluations")}</h2>{rows.map(r=><article key={r.id} style={{background:"white",padding:14,border:"1px solid #e2eae4",borderRadius:10,marginBottom:8}}><strong>{r.program.title}</strong> · {r.indicator}<p>Départ : {r.baselineValue??"—"} · Actuel : {r.currentValue} {r.unit}</p><small>{new Date(r.assessedAt).toLocaleDateString(lang === "ht" ? "ht-HT" : lang === "en" ? "en-US" : "fr-HT")}</small></article>)}
 </main>;
}
