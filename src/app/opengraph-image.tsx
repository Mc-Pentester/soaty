import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "SOATY — Sove Avni Timoun Yo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      padding: "88px",
      background: "linear-gradient(135deg, #f7f8f4 0%, #e8f4ed 100%)",
      color: "#174b39",
      fontFamily: "sans-serif",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div style={{
          width: 112, height: 112, borderRadius: 28, background: "#176b4b",
          color: "white", display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: 58, fontWeight: 800,
        }}>S</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 66, fontWeight: 800, letterSpacing: 2 }}>SOATY</div>
          <div style={{ fontSize: 26, color: "#1877b9" }}>Sove Avni Timoun Yo</div>
        </div>
      </div>
      <div style={{ marginTop: 64, fontSize: 46, lineHeight: 1.2, fontWeight: 700 }}>
        Ensemble pour l’avenir des enfants
      </div>
      <div style={{ marginTop: 24, fontSize: 28, color: "#52675c" }}>
        Éducation · Santé · Bien-être · Solidarité
      </div>
      <div style={{ position: "absolute", right: 82, bottom: 56, fontSize: 24, color: "#176b4b" }}>Haïti</div>
    </div>,
    size,
  );
}
