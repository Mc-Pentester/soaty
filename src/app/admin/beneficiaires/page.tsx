"use client";
import {useCallback,useEffect,useState} from "react";
import { useSearchParams } from "next/navigation";
import { resolveUiLanguage } from "@/lib/ui-language";
import { adminFormText } from "@/lib/admin-form-language";
type Family={id:string;reference:string;guardianName:string;guardianPhone:string;guardian2Name?:string|null;guardian2Phone?:string|null;guardian3Name?:string|null;guardian3Phone?:string|null;locality:string;active:boolean;consentAt:string;beneficiaries:{id:string;reference:string;name:string;ageBand:string;gender:string|null;active:boolean;photoMimeType:string|null;photoConsentAt:string|null}[]};
const field={padding:"10px 12px",border:"1px solid #ccd8cf",borderRadius:8,font:"inherit",width:"100%"} as const;
export default function BeneficiariesPage(){
 const searchParams=useSearchParams();
 const lang=resolveUiLanguage(searchParams.get("lang"));
 const t=(value:string)=>adminFormText(lang,value);
 const [rows,setRows]=useState<Family[]>([]),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [childPhoto,setChildPhoto]=useState<File|null>(null),[guardianName,setGuardianName]=useState(""),[guardianPhone,setGuardianPhone]=useState(""),[guardian2Name,setGuardian2Name]=useState(""),[guardian2Phone,setGuardian2Phone]=useState(""),[guardian3Name,setGuardian3Name]=useState(""),[guardian3Phone,setGuardian3Phone]=useState(""),[childName,setChildName]=useState(""),[locality,setLocality]=useState(""),[ageBand,setAgeBand]=useState("AGE_5_9"),[gender,setGender]=useState("UNSPECIFIED"),[query,setQuery]=useState("");
 const load=useCallback(async()=>{const r=await fetch("/api/internal/beneficiaries"+(query?"?q="+encodeURIComponent(query):""),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error("Accès refusé ou chargement impossible.");setRows(d.families??[]);},[query]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");setMessage("");try{const r=await fetch("/api/internal/beneficiaries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({guardianName,guardianPhone,guardian2Name,guardian2Phone,guardian3Name,guardian3Phone,locality,consent:true,beneficiaries:[{name:childName,ageBand,gender}]})});const d=await r.json();if(!r.ok)throw Error(d.error??"Création impossible");setGuardianName("");setGuardianPhone("");setGuardian2Name("");setGuardian2Phone("");setGuardian3Name("");setGuardian3Phone("");setChildName("");setLocality("");setMessage("Dossier enfant créé. Code bénéficiaire : "+d.family.beneficiaries[0].reference);await load();if(childPhoto)await uploadPhoto(d.family.beneficiaries[0].id,childPhoto);setChildPhoto(null);}catch(e){setError(e instanceof Error?e.message:"Erreur réseau");}finally{setBusy(false);}}
 async function uploadPhoto(beneficiaryId:string,file:File){if(!window.confirm("Confirmez-vous avoir obtenu le consentement explicite du responsable légal pour stocker la photo de cet enfant ?"))return;const form=new FormData();form.set("file",file);form.set("photoConsent","true");const r=await fetch("/api/internal/beneficiaries/"+beneficiaryId+"/photo",{method:"POST",body:form});const d=await r.json();if(!r.ok){setError(d.error==="DOCUMENT_STORAGE_NOT_CONFIGURED"?"Le stockage privé des photos n’est pas configuré.": "Téléversement de la photo impossible.");return;}setMessage("Photo de l’enfant enregistrée.");await load();}
 async function removePhoto(beneficiaryId:string){if(!window.confirm("Supprimer définitivement la photo de cet enfant ?"))return;const r=await fetch("/api/internal/beneficiaries/"+beneficiaryId+"/photo",{method:"DELETE"});if(!r.ok){setError("Suppression de la photo impossible.");return;}setMessage("Photo supprimée.");await load();}
 async function toggle(row:Family){if(!window.confirm(row.active?"Désactiver cette famille et ses dossiers bénéficiaires ?":"Réactiver cette famille ?"))return;const r=await fetch("/api/internal/beneficiaries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:row.id,active:!row.active})});if(!r.ok){setError("Modification impossible.");return;}await load();}
 return <main><h1>{t("Bénéficiaires et familles")}</h1><p>{t("Chaque enfant possède un dossier individuel, un nom et un code bénéficiaire. Les responsables légaux sont enregistrés avec le dossier.")}</p>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <section style={{background:"white",padding:20,borderRadius:12,border:"1px solid #e2eae4",marginBottom:22}}><h2>{t("Créer un dossier enfant")}</h2><form onSubmit={create} style={{display:"grid",gap:12,maxWidth:620}}>
 <label>Nom complet de l’enfant<input required minLength={2} maxLength={120} value={childName} onChange={e=>setChildName(e.target.value)} style={field}/></label>
 <label>Photo de l’enfant (facultative, JPEG/PNG/WebP, 5 Mo maximum)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setChildPhoto(e.target.files?.[0]??null)}/></label><small>Après la création du dossier, une confirmation de consentement du responsable légal sera demandée avant le téléversement.</small>
 <h3>Responsables légaux (2 obligatoires, 3e facultatif)</h3>
 <label>{t("Nom du responsable légal 1")}<input required minLength={2} maxLength={120} value={guardianName} onChange={e=>setGuardianName(e.target.value)} style={field}/></label>
 <label>{t("Téléphone du responsable")}<input required minLength={7} maxLength={40} value={guardianPhone} onChange={e=>setGuardianPhone(e.target.value)} style={field}/></label>
 <label>Nom du responsable légal 2<input required minLength={2} maxLength={120} value={guardian2Name} onChange={e=>setGuardian2Name(e.target.value)} style={field}/></label>
 <label>Téléphone du responsable 2<input required minLength={7} maxLength={40} value={guardian2Phone} onChange={e=>setGuardian2Phone(e.target.value)} style={field}/></label>
 <label>Nom du responsable légal 3 (facultatif)<input minLength={2} maxLength={120} value={guardian3Name} onChange={e=>setGuardian3Name(e.target.value)} style={field}/></label>
 <label>Téléphone du responsable 3 (facultatif)<input minLength={7} maxLength={40} value={guardian3Phone} onChange={e=>setGuardian3Phone(e.target.value)} style={field}/></label>
 <label>{t("Localité (sans adresse précise)")}<input required minLength={2} maxLength={120} value={locality} onChange={e=>setLocality(e.target.value)} style={field}/></label>
 <label>{t("Tranche d’âge")}<select value={ageBand} onChange={e=>setAgeBand(e.target.value)} style={field}><option value="UNDER_5">{t("Moins de 5 ans")}</option><option value="AGE_5_9">{t("5 à 9 ans")}</option><option value="AGE_10_14">{t("10 à 14 ans")}</option><option value="AGE_15_17">{t("15 à 17 ans")}</option></select></label>
 <label>{t("Genre (facultatif)")}<select value={gender} onChange={e=>setGender(e.target.value)} style={field}><option value="UNSPECIFIED">{t("Non renseigné")}</option><option value="F">{t("Féminin")}</option><option value="M">{t("Masculin")}</option></select></label>
 <label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" required/> Le responsable légal confirme son consentement à l’enregistrement de ce dossier.</label>
 <button disabled={busy} type="submit">{busy?"Enregistrement…":"Créer le dossier"}</button></form></section>
 <h2>{t("Dossiers enregistrés")}</h2><input aria-label="Rechercher par code ou nom de l’enfant" placeholder="Rechercher par code ou nom de l’enfant" value={query} onChange={e=>setQuery(e.target.value)} style={{...field,maxWidth:620,marginBottom:12}}/>{rows.map(row=><article key={row.id} style={{background:"white",padding:16,border:"1px solid #e2eae4",borderRadius:10,marginBottom:10}}>
 <strong>{row.reference}</strong> · {row.guardianName} · {row.locality}<p>{row.guardianPhone} · {row.guardian2Name} ({row.guardian2Phone}){row.guardian3Name ? " · "+row.guardian3Name+" ("+row.guardian3Phone+")" : ""} · {row.beneficiaries.length} enfant(s) · {row.active?"Actif":"Inactif"}</p>
 {row.beneficiaries.map(b=><div key={b.id} style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",margin:"10px 0",padding:"10px 0",borderTop:"1px solid #e2eae4"}}>
 {b.photoMimeType&&<img src={"/api/internal/beneficiaries/"+b.id+"/photo"} alt={"Photo de "+(b.name||"l’enfant")} width={64} height={64} style={{width:64,height:64,objectFit:"cover",borderRadius:8}}/>}
 <div style={{flex:"1 1 220px"}}><strong>{b.name || "Nom à compléter"}</strong> · {b.reference}<div>{b.ageBand.replaceAll("_"," ")} — {b.active?"Actif":"Inactif"} — {b.photoMimeType?"Photo enregistrée":"Sans photo"}</div></div>
 <label style={{fontSize:13}}>Ajouter/remplacer la photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={!row.active} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadPhoto(b.id,file);e.currentTarget.value="";}}/></label>
 {b.photoMimeType&&<button type="button" onClick={()=>void removePhoto(b.id)}>Supprimer la photo</button>}
 <button disabled={!row.active} onClick={async()=>{const r=await fetch("/api/internal/beneficiaries",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({beneficiaryId:b.id,active:!b.active})});if(!r.ok){setError("Modification du bénéficiaire impossible.");return;}await load();}}>{b.active?"Désactiver":"Réactiver"}</button>
 </div>)}
 <button onClick={()=>void toggle(row)}>{row.active?"Désactiver":"Réactiver"}</button></article>)}
 </main>;
}
