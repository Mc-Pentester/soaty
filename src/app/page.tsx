import { prisma } from "@/lib/prisma";

// Campaigns and donation totals are database-backed and must be read at request time.
export const dynamic = "force-dynamic";

function formatMoney(minor:bigint,currency:"HTG"|"USD"){
  return new Intl.NumberFormat("fr-HT",{style:"currency",currency}).format(Number(minor)/100);
}
export default async function Home(){
  const now=new Date();
  const campaigns=await prisma.campaign.findMany({
    where:{active:true,AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gte:now}}]}]},
    orderBy:{createdAt:"desc"},take:12,
    select:{id:true,title:true,description:true,targetMinor:true,targetCurrency:true}
  });
  const totals=await prisma.donation.groupBy({
    by:["campaignId","currency"],where:{campaignId:{in:campaigns.map(c=>c.id)},status:"VALIDATED"},_sum:{amountMinor:true}
  });
  return <main style={{maxWidth:1080,margin:"0 auto",padding:"32px 24px 80px"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16}}>
      <a href="/" style={{fontWeight:800,fontSize:24,textDecoration:"none",letterSpacing:".04em"}}>SOATY</a>
      <nav style={{display:"flex",gap:20,fontSize:14}}><a href="#mission">Notre mission</a><a href="#campagnes">Campagnes</a><a href="#campagnes">Faire un don</a></nav>
    </header>
    <section style={{padding:"88px 0 60px",maxWidth:760}}>
      <p style={{color:"var(--brand)",fontWeight:700,letterSpacing:".12em",textTransform:"uppercase"}}>Sove Avni Timoun Yo</p>
      <h1 style={{fontSize:"clamp(42px,7vw,76px)",lineHeight:1.04,margin:"18px 0"}}>Ensemble, ouvrons l’avenir des enfants.</h1>
      <p style={{fontSize:19,lineHeight:1.7,color:"var(--muted)"}}>Une plateforme pour mobiliser les dons, soutenir des projets utiles et rendre compte de chaque contribution avec transparence.</p>
      <a href="#campagnes" style={{display:"inline-block",marginTop:22,padding:"14px 22px",borderRadius:8,background:"var(--brand)",color:"white",fontWeight:700,textDecoration:"none"}}>Découvrir les campagnes</a>
    </section>
    <section id="mission" style={{borderTop:"1px solid #dce5de",padding:"32px 0"}}><h2 style={{fontSize:30}}>Une aide suivie et responsable</h2><p style={{maxWidth:700,lineHeight:1.7,color:"var(--muted)"}}>SOATY place la protection des enfants, la bonne gestion des ressources et la transparence au cœur de son action.</p></section>
    <section id="campagnes" style={{padding:"24px 0"}}><h2 style={{fontSize:30}}>Campagnes en cours</h2>
      {campaigns.length===0?<p style={{color:"var(--muted)"}}>Les prochaines campagnes seront publiées ici.</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(260px,1fr))",gap:16}}>
        {campaigns.map(c=>{const collected=totals.filter(t=>t.campaignId===c.id&&t.currency===c.targetCurrency).reduce((sum,t)=>sum+(t._sum.amountMinor??0n),0n);const pct=c.targetMinor>0n?Math.min(100,Number(collected*100n/c.targetMinor)):0;return <article key={c.id} style={{background:"white",padding:22,borderRadius:12,border:"1px solid #e2eae4"}}>
          <h3 style={{marginTop:0}}>{c.title}</h3><p style={{lineHeight:1.6,color:"var(--muted)"}}>{c.description}</p><strong>{formatMoney(collected,c.targetCurrency)} collectés</strong><p style={{fontSize:13,color:"var(--muted)"}}>Objectif : {formatMoney(c.targetMinor,c.targetCurrency)}</p>
          <div aria-label={pct+" % de l’objectif atteint"} style={{height:9,background:"#e7eee9",borderRadius:99,overflow:"hidden"}}><div style={{height:"100%",width:pct+"%",background:"var(--brand)"}}/></div><p style={{fontSize:12,color:"var(--muted)"}}>{pct}% de l’objectif · {c.targetCurrency}</p>
        </article>})}
      </div>}
    </section>
    <footer style={{marginTop:56,paddingTop:22,borderTop:"1px solid #dce5de",fontSize:13,color:"var(--muted)"}}>SOATY · Sove Avni Timoun Yo · Les paiements en ligne seront activés après validation des moyens de paiement.</footer>
  </main>;
}
