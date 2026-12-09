"use client";
import { use, useEffect, useState } from "react";
import { signOut } from "next-auth/react";

type Row = {
  id: string; receiptNumber: string; finalReceiptNumber: string | null; amountMinor: string;
  currency: "HTG" | "USD"; channel: string; status: "PENDING" | "VALIDATED" | "CANCELLED";
  createdAt: string; validatedAt: string | null; campaign: { title: string } | null;
};
type Payload = {
  donor: { id: string; name: string }; donations: Row[]; page: number; total: number; totalPages: number;
  validatedTotals: { currency: "HTG" | "USD"; amountMinor: string; count: number }[];
};
const field = { padding: "9px 12px", border: "1px solid #cbd5ce", borderRadius: 8, background: "white" };
const money = (minor: string, currency: string) => new Intl.NumberFormat("fr-HT", { style: "currency", currency }).format(Number(minor) / 100);

export default function DonorHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Payload | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch(`/api/internal/donors/${encodeURIComponent(id)}/history?page=${page}`, { cache: "no-store" })
      .then(async response => {
        const payload = await response.json() as Payload & { error?: string };
        if (!response.ok) throw new Error(payload.error === "UNAUTHENTICATED" ? "Connexion requise." : payload.error === "FORBIDDEN" ? "Accès non autorisé." : "Historique indisponible.");
        if (active) setData(payload);
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Erreur réseau."); });
    return () => { active = false; };
  }, [id, page]);
  return <main style={{ maxWidth: 1050, margin: "0 auto", padding: "32px 24px 72px" }}>
    <a href="/admin/donateurs" style={{ color: "var(--muted)", textDecoration: "none" }}>← Retour aux donateurs</a>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><h1 style={{ fontSize: 32 }}>Historique des dons</h1><p style={{ color: "var(--muted)" }}>{data?.donor.name ?? "Chargement du donateur…"}</p></div>
      <button onClick={() => void signOut({ callbackUrl: "/connexion" })} style={field}>Déconnexion</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {data && <>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 12, margin: "20px 0" }}>
        {(["HTG", "USD"] as const).map(currency => {
          const total = data.validatedTotals.find(item => item.currency === currency);
          return <article key={currency} style={{ padding: 18, background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
            <p style={{ color: "var(--muted)", margin: 0 }}>Total validé · {currency}</p>
            <strong style={{ fontSize: 24 }}>{money(total?.amountMinor ?? "0", currency)}</strong>
            <p style={{ color: "var(--muted)", marginBottom: 0 }}>{total?.count ?? 0} don(s) validé(s)</p>
          </article>;
        })}
      </section>
      <p>{data.total} don(s) enregistré(s), tous statuts confondus.</p>
      <div style={{ overflowX: "auto", background: "white", border: "1px solid #e2eae4", borderRadius: 12 }}>
        <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", textAlign: "left" }}>
          <thead><tr>{["Date", "Reçu", "Campagne", "Montant", "Canal", "Statut"].map(label => <th key={label} style={{ padding: 12, borderBottom: "1px solid #e2eae4" }}>{label}</th>)}</tr></thead>
          <tbody>{data.donations.map(row => <tr key={row.id}>
            <td style={{ padding: 12 }}>{new Date(row.createdAt).toLocaleDateString("fr-HT")}</td>
            <td style={{ padding: 12 }}>{row.finalReceiptNumber ?? row.receiptNumber}</td>
            <td style={{ padding: 12 }}>{row.campaign?.title ?? "Fonds général"}</td>
            <td style={{ padding: 12, whiteSpace: "nowrap" }}>{money(row.amountMinor, row.currency)}</td>
            <td style={{ padding: 12 }}>{row.channel}</td>
            <td style={{ padding: 12 }}>{row.status === "VALIDATED" ? "Validé" : row.status === "PENDING" ? "En attente" : "Annulé"}</td>
          </tr>)}
          {data.donations.length === 0 && <tr><td colSpan={6} style={{ padding: 18 }}>Aucun don associé à ce donateur.</td></tr>}</tbody>
        </table>
      </div>
      <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
        <button disabled={page <= 1} onClick={() => setPage(value => value - 1)} style={field}>Précédent</button>
        <span>Page {data.page} sur {data.totalPages}</span>
        <button disabled={page >= data.totalPages} onClick={() => setPage(value => value + 1)} style={field}>Suivant</button>
      </nav>
    </>}
  </main>;
}
