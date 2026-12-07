const pillars = [
  { title: "Donner", text: "Soutenez les campagnes et les projets de SOATY, en ligne ou sur le terrain." },
  { title: "Agir", text: "Les équipes suivent les collectes, les dépenses et les actions réalisées." },
  { title: "Rendre compte", text: "Chaque mouvement financier est documenté et traçable." },
];

export default function Home() {
  return <main style={{maxWidth: 1080, margin: "0 auto", padding: "32px 24px 80px"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16}}>
      <a href="/" style={{fontWeight:800,fontSize:24,textDecoration:"none",letterSpacing:".04em"}}>SOATY</a>
      <nav style={{display:"flex",gap:20,fontSize:14}}><a href="#mission">Notre mission</a><a href="#actions">Nos actions</a><a href="#don">Faire un don</a></nav>
    </header>
    <section style={{padding:"100px 0 76px",maxWidth:760}}>
      <p style={{color:"var(--brand)",fontWeight:700,letterSpacing:".12em",textTransform:"uppercase"}}>Sove Avni Timoun Yo</p>
      <h1 style={{fontSize:"clamp(42px,7vw,76px)",lineHeight:1.04,margin:"18px 0"}}>Ensemble, ouvrons l’avenir des enfants.</h1>
      <p style={{fontSize:19,lineHeight:1.7,color:"var(--muted)"}}>Une plateforme pour mobiliser les dons, soutenir des projets utiles et rendre compte de chaque contribution avec transparence.</p>
      <a id="don" href="mailto:contact@soaty.org?subject=Faire%20un%20don" style={{display:"inline-block",marginTop:22,padding:"14px 22px",borderRadius:8,background:"var(--brand)",color:"white",fontWeight:700,textDecoration:"none"}}>Soutenir SOATY</a>
      <p style={{fontSize:12,color:"var(--muted)",marginTop:12}}>Les moyens de paiement seront activés après validation des comptes marchands et des intégrations.</p>
    </section>
    <section id="mission" style={{borderTop:"1px solid #dce5de",padding:"42px 0"}}><h2 style={{fontSize:30}}>Une aide suivie et responsable</h2><p style={{maxWidth:700,lineHeight:1.7,color:"var(--muted)"}}>SOATY — Sove Avni Timoun Yo — place la protection des enfants, la bonne gestion des ressources et la transparence au cœur de son action.</p></section>
    <section id="actions" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16}}>{pillars.map(p=><article key={p.title} style={{background:"white",padding:24,borderRadius:12,border:"1px solid #e2eae4"}}><h3>{p.title}</h3><p style={{lineHeight:1.65,color:"var(--muted)"}}>{p.text}</p></article>)}</section>
    <footer style={{marginTop:72,paddingTop:22,borderTop:"1px solid #dce5de",fontSize:13,color:"var(--muted)"}}>SOATY · Sove Avni Timoun Yo · Plateforme en construction</footer>
  </main>;
}
