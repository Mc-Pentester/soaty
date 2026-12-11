"use client";
import {useCallback,useEffect,useState} from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
type Family={id:string;reference:string;guardianName:string;guardianPhone:string;locality:string;active:boolean;consentAt:string;beneficiaries:{id:string;reference:string;ageBand:string;gender:string|null;active:boolean}[]};
const field={padding:"10px 12px",border:"1px solid #ccd8cf",borderRadius:8,font:"inherit",width:"100%"} as const;
export default function BeneficiariesPage(){
 const searchParams=useSearchParams();
 const lang=resolveUiLanguage(searchParams.get("lang"));
 const t=(value:string)=>adminFormText(lang,value);
 const [rows,setRows]=useState<Family[]>([]),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [guardianName,setGuardianName]=useState(""),[guardianPhone,setGuardianPhone]=useState(""),[locality,setLocality]=useState(""),[ageBand,setAgeBand]=useState("AGE_5_9"),[gender,setGender]=useState("UNSPECIFIED");
 const load=useCallback(async()=>{const r=await fetch("/api/internal/beneficiaries",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error("Accès refusé ou chargement impossible.");setRows(d.families??[]);},[]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");setMessage("");try{const r=await fetch("/api/internal/beneficiaries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({guardianName,guardianPhone,locality,consent:true,beneficiaries:[{ageBand,gender}]})});const d=await r.json();if(!r.ok)throw Error(d.error??"Création impossible");setGuardianName("");setGuardianPhone("");setLocality("");setMessage("Dossier familial créé. Référence bénéficiaire : "+d.family.beneficiaries[0].reference);await load();}catch(e){setError(e instanceof Error?e.message:"Erreur réseau");}finally{setBusy(false);}}
 async function toggle(row:Family){if(!window.confirm(row.active?"Désactiver cette famille et ses dossiers bénéficiaires ?":"Réactiver cette famille ?"))return;const r=await fetch("/api/internal/beneficiaries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:row.id,active:!row.active})});if(!r.ok){setError("Modification impossible.");return;}await load();}
 return <main><h1>{t("Bénéficiaires et familles")}</h1><p>{t("Les enfants sont identifiés par une référence interne. Aucun nom, date de naissance, photo ou diagnostic médical n’est collecté dans ce module.")}</p>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginBottom:22}}><h2>{t("Créer un dossier familial")}</h2><form onSubmit={create} style={{display:"grid",gap:12,maxWidth:620}}>
 <label>{t("Nom du responsable légal")}<input required minLength={2} maxLength={120} value={guardianName} onChange={e=>setGuardianName(e.target.value)} style={field}/></label>
 <label>{t("Téléphone du responsable")}<input required minLength={7} maxLength={40} value={guardianPhone} onChange={e=>setGuardianPhone(e.target.value)} style={field}/></label>
 <label>{t("Localité (sans adresse précise)")}<input required minLength={2} maxLength={120} value={locality} onChange={e=>setLocality(e.target.value)} style={field}/></label>
 <label>{t("Tranche d’âge")}<select value={ageBand} onChange={e=>setAgeBand(e.target.value)} style={field}><option value="UNDER_5">{t("Moins de 5 ans")}</option><option value="AGE_5_9">{t("5 à 9 ans")}</option><option value="AGE_10_14">{t("10 à 14 ans")}</option><option value="AGE_15_17">{t("15 à 17 ans")}</option></select></label>
 <label>{t("Genre (facultatif)")}<select value={gender} onChange={e=>setGender(e.target.value)} style={field}><option value="UNSPECIFIED">{t("Non renseigné")}</option><option value="F">{t("Féminin")}</option><option value="M">{t("Masculin")}</option></select></label>
 <label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" required/> Le responsable légal confirme son consentement à l’enregistrement de ce dossier.</label>
 <button disabled={busy} type="submit">{busy?"Enregistrement…":"Créer le dossier"}</button></form></section>
 <h2>{t("Dossiers enregistrés")}</h2>{rows.map(row=><article key={row.id} style={{background:"white",padding:16,border:"1px solid #e2eae4",borderRadius:10,marginBottom:10}}>
 <strong>{row.reference}</strong> · {row.guardianName} · {row.locality}<p>{row.guardianPhone} · {row.beneficiaries.length} bénéficiaire(s) · {row.active?"Actif":"Inactif"}</p>
 {row.beneficiaries.map(b=><p key={b.id} style={{margin:"5px 0"}}>{b.reference} — {b.ageBand.replaceAll("_"," ")} — {b.active?"Actif":"Inactif"} <button disabled={!row.active} onClick={async()=>{const r=await fetch("/api/internal/beneficiaries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({beneficiaryId:b.id,active:!b.active})});if(!r.ok){setError("Modification du bénéficiaire impossible.");return;}await load();}}>{b.active?"Désactiver":"Réactiver"}</button></p>)}
 <button onClick={()=>void toggle(row)}>{row.active?"Désactiver":"Réactiver"}</button></article>)}
 </main>;
}
