import Link from "next/link";
import { Brand } from "@/components/brand";

const sources = [
  { label: "STRING", href: "https://string-db.org/" },
  { label: "Reactome", href: "https://reactome.org/" },
  { label: "RCSB PDB", href: "https://www.rcsb.org/" },
  { label: "PubChem", href: "https://pubchem.ncbi.nlm.nih.gov/" },
  { label: "Europe PMC", href: "https://europepmc.org/" },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted/30 print:hidden">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-3">
            <Brand />
            <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
              An evidence-traceable workbench for target prioritisation and
              structure-based docking hypotheses. Built for reproducible,
              inspectable computational research.
            </p>
          </div>
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Product
            </p>
            <ul className="space-y-2 text-[13px]">
              <li><Link className="hover:text-primary" href="/methods">Methods &amp; limitations</Link></li>
              <li><Link className="hover:text-primary" href="/demo">COX-2 case study</Link></li>
              <li><Link className="hover:text-primary" href="/dashboard">Workspace</Link></li>
              <li><Link className="hover:text-primary" href="/privacy">Privacy</Link></li>
              <li><Link className="hover:text-primary" href="/terms">Terms</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Sources
            </p>
            <ul className="space-y-2 text-[13px]">
              {sources.map((source) => (
                <li key={source.label}>
                  <a
                    className="text-muted-foreground hover:text-primary"
                    href={source.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t pt-5">
          <p className="text-[11px] leading-5 text-muted-foreground">
            <strong className="font-medium text-foreground">Research use only.</strong>{" "}
            Computational predictions are exploratory. Docking scores are not
            experimental binding affinities or proof of inhibition. Biological
            activity, selectivity, mechanism and safety require independent
            experimental validation. Do not upload identifiable patient data.
          </p>
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            BioTarget AI · v1.0 · Built with Next.js, Drizzle, AutoDock Vina ·
            Data attributed to the sources above
          </p>
        </div>
      </div>
    </footer>
  );
}
