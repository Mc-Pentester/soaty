"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type DocumentItem = {
  id: string; title: string; description: string | null; category: "PROJECT" | "PUBLIC_REPORT";
  projectName: string | null; originalName: string; mimeType: string; sizeBytes: number;
  publishedAt: string | null; createdAt: string;
};

export default function PartnerSpaceClient({ canManage }: { canManage: boolean }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [category, setCategory] = useState<"ALL" | "PROJECT" | "PUBLIC_REPORT">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/partner/documents", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error("Impossible de charger les documents.");
      setDocuments(data.documents ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de chargement."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaving(true);
    const formElement = event.currentTarget;
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/partner/documents", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error === "DOCUMENT_STORAGE_NOT_CONFIGURED" ? "Le stockage privé des documents n’est pas configuré." : "Le téléversement a échoué.");
      formElement.reset();
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur de téléversement."); }
    finally { setSaving(false); }
  }

  async function setDocumentState(id: string, patch: { published?: boolean; archived?: boolean }) {
    setError("");
    const response = await fetch("/api/partner/documents/" + encodeURIComponent(id), {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
    });
    if (!response.ok) { setError("La modification du document a échoué."); return; }
    await refresh();
  }

  const visible = documents.filter((doc) => category === "ALL" || doc.category === category);
  const grouped = [
    { key: "PROJECT" as const, title: "Documents de projet" },
    { key: "PUBLIC_REPORT" as const, title: "Rapports publics" },
  ];

  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 20px 64px", color: "#173b59" }}>
      <header style={{ marginBottom: 28 }}>
        <p style={{ color: "#176b4b", fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", fontSize: 12 }}>SOATY • Espace sécurisé</p>
        <h1 style={{ fontSize: 32, margin: "8px 0" }}>Espace partenaire</h1>
        <p style={{ color: "#5e6e68", maxWidth: 720, lineHeight: 1.7 }}>Consultez en ligne les documents des projets et les rapports publics mis à disposition par SOATY. Les fichiers sont protégés et accessibles après connexion.</p>
      </header>

      {canManage && (
        <section style={{ border: "1px solid #dce7df", borderRadius: 14, padding: 20, marginBottom: 28, background: "#f8fbf8" }}>
          <h2 style={{ fontSize: 20, marginTop: 0 }}>Téléverser un document</h2>
          <form onSubmit={upload} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
            <label style={labelStyle}>Titre du document<input name="title" required minLength={2} maxLength={180} style={fieldStyle} /></label>
            <label style={labelStyle}>Catégorie<select name="category" required style={fieldStyle}><option value="PROJECT">Projet</option><option value="PUBLIC_REPORT">Rapport public</option></select></label>
            <label style={labelStyle}>Nom du projet<input name="projectName" required maxLength={180} style={fieldStyle} /></label>
            <label style={labelStyle}>Fichier (PDF, JPG, PNG)<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required style={fieldStyle} /></label>
            <label style={{ ...labelStyle, gridColumn: "1 / -1" }}>Description<textarea name="description" maxLength={2000} rows={2} style={fieldStyle} /></label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}><input name="published" type="checkbox" value="true" /> Publier immédiatement pour les partenaires</label>
            <div><button disabled={saving} style={buttonStyle}>{saving ? "Téléversement…" : "Ajouter le document"}</button></div>
          </form>
          <p style={{ color: "#66756d", fontSize: 12, marginBottom: 0 }}>Taille maximale : 10 Mo. Les documents non publiés restent visibles uniquement par les responsables autorisés.</p>
        </section>
      )}

      <nav aria-label="Catégories de documents" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
        {([["ALL","Tous les documents"],["PROJECT","Projets"],["PUBLIC_REPORT","Rapports publics"]] as const).map(([value,label]) =>
          <button key={value} type="button" onClick={() => setCategory(value)} aria-pressed={category === value}
            style={{ ...tabStyle, background: category === value ? "#176b4b" : "#fff", color: category === value ? "#fff" : "#176b4b" }}>{label}</button>
        )}
      </nav>

      {error && <p role="alert" style={{ color: "#b42318", background: "#fff1f0", padding: 12, borderRadius: 8 }}>{error}</p>}
      {loading ? <p>Chargement des documents…</p> : visible.length === 0 ? <p style={{ color: "#65736b" }}>Aucun document disponible dans cette catégorie pour le moment.</p> :
        grouped.filter((group) => category === "ALL" || category === group.key).map((group) => {
          const items = visible.filter((doc) => doc.category === group.key);
          if (!items.length) return null;
          return <section key={group.key} style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 21 }}>{group.title}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 14 }}>
              {items.map((doc) => <article key={doc.id} style={{ border: "1px solid #e0e8e2", borderRadius: 12, padding: 16, background: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 11, color: "#176b4b", fontWeight: 800, textTransform: "uppercase" }}>{group.key === "PROJECT" ? "Projet" : "Rapport public"}</span>
                  {canManage && <span style={{ fontSize: 11, color: doc.publishedAt ? "#176b4b" : "#9a6700" }}>{doc.publishedAt ? "Publié" : "Brouillon"}</span>}
                </div>
                <h3 style={{ fontSize: 17, margin: "10px 0 6px" }}>{doc.title}</h3>
                {doc.projectName && <p style={{ margin: "0 0 8px", color: "#176b4b", fontSize: 13 }}>{doc.projectName}</p>}
                {doc.description && <p style={{ color: "#65736b", fontSize: 13, lineHeight: 1.6 }}>{doc.description}</p>}
                <p style={{ color: "#758078", fontSize: 11 }}>{doc.originalName} • {(doc.sizeBytes / 1024 / 1024).toFixed(2)} Mo</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 14 }}>
                  <a href={"/api/partner/documents/" + encodeURIComponent(doc.id) + "/file?mode=inline"} target="_blank" rel="noopener noreferrer" style={linkStyle}>Consulter en ligne</a>
                  <a href={"/api/partner/documents/" + encodeURIComponent(doc.id) + "/file?mode=download"} style={linkStyle}>Télécharger</a>
                </div>
                {canManage && <div style={{ display: "flex", gap: 12, marginTop: 14, paddingTop: 12, borderTop: "1px solid #edf1ed" }}>
                  <button type="button" onClick={() => void setDocumentState(doc.id, { published: !doc.publishedAt })} style={smallButton}>{doc.publishedAt ? "Retirer la publication" : "Publier"}</button>
                  <button type="button" onClick={() => void setDocumentState(doc.id, { archived: true })} style={{ ...smallButton, color: "#b42318" }}>Archiver</button>
                </div>}
              </article>)}
            </div>
          </section>;
        })}
    </main>
  );
}

const labelStyle: React.CSSProperties = { display: "grid", gap: 6, fontSize: 12, fontWeight: 700 };
const fieldStyle: React.CSSProperties = { width: "100%", border: "1px solid #cbd8ce", borderRadius: 7, padding: 10, background: "#fff", color: "#173b59", minHeight: 40 };
const buttonStyle: React.CSSProperties = { background: "#176b4b", color: "#fff", border: 0, borderRadius: 7, padding: "11px 16px", fontWeight: 800, cursor: "pointer" };
const tabStyle: React.CSSProperties = { border: "1px solid #176b4b", borderRadius: 999, padding: "9px 15px", fontWeight: 700, cursor: "pointer" };
const linkStyle: React.CSSProperties = { color: "#176b4b", fontSize: 13, fontWeight: 800, textDecoration: "underline" };
const smallButton: React.CSSProperties = { background: "transparent", border: 0, color: "#176b4b", fontWeight: 700, cursor: "pointer", fontSize: 12 };
