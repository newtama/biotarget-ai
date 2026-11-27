import { NextResponse } from "next/server";

export function GET() {
  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const body = `# BioTarget AI

> An evidence-traceable research workbench that connects gene lists, identifier mapping,
> STRING association networks, Reactome pathways, RCSB PDB structures, PubChem compounds,
> AutoDock Vina docking and a reproducible report + manifest.

BioTarget AI is a research prototype. Computational predictions are exploratory. Docking
scores are not experimental binding affinities or proof of inhibition. Do not upload
patient-identifiable data.

## Pages

- [Home](${base}/): product overview and positioning.
- [COX-2 case study](${base}/demo): read-only, seeded end-to-end example with real outputs.
- [Methods and limitations](${base}/methods): data-type rules, scoring rubric, docking rules,
  AI guardrails, provider versions and attribution.
- [About](${base}/about): why the prototype exists.
- [Privacy](${base}/privacy) and [Terms](${base}/terms): data handling and research-use terms.

## What the case study demonstrates

- 24-gene curated inflammation panel, declared as a gene list (no expression inference).
- MyGene.info mapping with human review; STRING 12.5 network at required score 400.
- Reactome over-representation with per-pathway hit genes; Europe PMC record counts.
- Versioned rubric (35% expression, 25% pathway, 20% network, 20% literature) with coverage
  renormalisation. The rubric ranks TNF first and PTGS2 fifth; the case study keeps that result.
- RCSB 5KIR chain A, PubChem compound identities, AutoDock Vina 1.2.7 docking and a
  symmetry-corrected redocking RMSD of 0.825 A for the co-crystal control.
- JSON manifest with input hashes, provider versions, parameters and checksums.

## Citation

When referring to the workflow, cite the underlying providers: STRING, Reactome, RCSB PDB,
PubChem, Europe PMC, AutoDock Vina (Eberhardt et al., 2021, DOI 10.1021/acs.jcim.1c00203),
Meeko and RDKit. See ${base}/methods for links and licences.
`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
