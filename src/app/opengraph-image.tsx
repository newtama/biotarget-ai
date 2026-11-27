import { ImageResponse } from "next/og";

export const alt = "BioTarget AI — evidence-traceable target and docking workbench";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#fbfaf7",
          color: "#1b2028",
          padding: "64px 72px",
          borderTop: "10px solid #0f5f5c",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 10,
              border: "2px solid #0f5f5c",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#0f5f5c",
              fontSize: 26,
              fontWeight: 700,
            }}
          >
            +
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 30, fontWeight: 600 }}>BioTarget</span>
            <span
              style={{
                fontSize: 14,
                letterSpacing: 3,
                color: "#0f5f5c",
                border: "1px solid #0f5f5c",
                padding: "2px 7px",
                borderRadius: 3,
              }}
            >
              AI
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 66,
              lineHeight: 1.05,
              fontWeight: 600,
              letterSpacing: -2,
              maxWidth: 900,
            }}
          >
            <span>From a gene list to a docking hypothesis,</span>
            <span style={{ color: "#0f5f5c" }}>with the receipts.</span>
          </div>
          <div style={{ fontSize: 24, color: "#5a616b", maxWidth: 820, lineHeight: 1.4 }}>
            Evidence-traceable target prioritisation, structures, compounds, Vina docking and a
            reproducible manifest.
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, color: "#6b7280" }}>
          <span>STRING 12.5 · Reactome · RCSB PDB · PubChem · AutoDock Vina 1.2.7</span>
          <span style={{ color: "#0f5f5c" }}>biotarget.ai</span>
        </div>
      </div>
    ),
    size
  );
}
