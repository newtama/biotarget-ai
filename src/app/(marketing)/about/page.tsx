import Link from "next/link";
import { ArrowRight, Database, GitBranch, ShieldCheck } from "lucide-react";
import { ResearchDisclaimer } from "@/components/research/evidence";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "About",
  description:
    "Why BioTarget AI exists: evidence-traceable computational workflows for biomedical research, built as a research prototype and portfolio.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">About</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.03em] sm:text-[44px]">
        A research workbench, not a dashboard with a biology theme.
      </h1>
      <p className="mt-4 text-[14px] leading-7 text-muted-foreground">
        BioTarget AI is a prototype for the part of computational biology that is usually left in
        notebooks: the chain of decisions between an input and a result. It connects public evidence
        resources and a docking engine, then keeps the inputs, versions, parameters and outputs in
        one inspectable record.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          { icon: Database, title: "Provenance first", body: "Hashes, versions and parameters are stored with the result, not reconstructed later." },
          { icon: GitBranch, title: "Human decisions", body: "Ambiguous mappings, chain choices and boxes are explicit and reviewable." },
          { icon: ShieldCheck, title: "Cautious claims", body: "Predicted, computed and observed evidence are labelled differently in every view." },
        ].map((item) => (
          <div key={item.title} className="rounded-md border bg-card p-4">
            <item.icon className="size-4 text-primary" aria-hidden />
            <h2 className="mt-3 text-[13px] font-semibold">{item.title}</h2>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{item.body}</p>
          </div>
        ))}
      </div>

      <section className="mt-10 space-y-6 text-[13px] leading-7 text-muted-foreground">
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight text-foreground">Why it exists</h2>
          <p className="mt-2">
            Research teams move between GEO, identifier tools, STRING, Reactome, RCSB PDB, PubChem,
            docking programs, viewers and document editors. The friction is not only time: it is the
            missing thread between what was run and what was reported. This prototype explores whether
            a guided, auditable workflow can reduce that friction without overstating what the tools
            can tell us.
          </p>
        </div>
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight text-foreground">What it is not</h2>
          <p className="mt-2">
            It is not a full RNA-seq pipeline, a clinical decision system, a virtual screening
            platform for millions of compounds, or a substitute for experimental validation. The
            docking score is a hypothesis-generating signal. The ranking is a transparent rubric, not
            a probability.
          </p>
        </div>
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight text-foreground">How it is built</h2>
          <p className="mt-2">
            Next.js and TypeScript for the application, PostgreSQL and Drizzle for the record,
            Better Auth for accounts, and a Python worker for receptor/ligand preparation and
            AutoDock Vina. The public case study is seeded from a frozen fixture built with a
            documented script, so the demo is reproducible and does not call external providers at
            view time.
          </p>
        </div>
      </section>

      <ResearchDisclaimer className="mt-8">
        This is a research prototype. It is not medical advice and must not be used for clinical
        decisions. Do not upload identifiable patient data.
      </ResearchDisclaimer>

      <div className="mt-8 flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/demo">Open the case study <ArrowRight className="ml-1.5 size-4" aria-hidden /></Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/methods">Read the methods</Link>
        </Button>
      </div>
    </div>
  );
}
