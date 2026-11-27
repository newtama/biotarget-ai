import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CircleDot,
  Database,
  FileCheck2,
  GitBranch,
  Move3d,
  ShieldCheck,
} from "lucide-react";
import { EvidenceBadge, ResearchDisclaimer, StatusChip } from "@/components/research/evidence";
import { Button } from "@/components/ui/button";

const sources = ["STRING 12.5", "Reactome", "RCSB PDB", "PubChem", "AutoDock Vina 1.2.7"];

const steps = [
  {
    icon: Database,
    title: "Bring the evidence",
    body: "Paste a gene list, upload a DEG table. Every file gets a SHA-256, a source, and a declared data type.",
    tag: "OBSERVED",
  },
  {
    icon: GitBranch,
    title: "Map, network, enrich",
    body: "Deterministic identifier mapping with a human review step, then STRING associations and Reactome over-representation.",
    tag: "COMPUTED",
  },
  {
    icon: Boxes,
    title: "Pick a target, then a structure",
    body: "A versioned rubric decomposes the evidence. RCSB structures are inspected by method, chain and bound ligand — not resolution alone.",
    tag: "COMPUTED",
  },
  {
    icon: Move3d,
    title: "Dock, inspect, report",
    body: "Prepare receptor and ligands, define the box from the co-crystal ligand, run Vina in a worker, and read the pose next to its parameters.",
    tag: "PREDICTED",
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="pointer-events-none absolute inset-0 grid-paper opacity-40" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-sm border bg-background/80 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              <CircleDot className="size-3 text-primary" aria-hidden />
              Research workbench · v1.0
            </p>
            <h1 className="max-w-xl text-[40px] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-[56px]">
              From a gene list to a docking hypothesis,
              <span className="text-primary"> with the receipts.</span>
            </h1>
            <p className="mt-6 max-w-lg text-[15px] leading-7 text-muted-foreground">
              BioTarget AI connects identifier mapping, STRING networks, Reactome
              pathways, RCSB structures, PubChem compounds and AutoDock Vina into
              one reproducible run. Every number is labelled{" "}
              <strong className="font-medium text-foreground">observed</strong>,{" "}
              <strong className="font-medium text-foreground">computed</strong>,{" "}
              <strong className="font-medium text-foreground">predicted</strong> or{" "}
              <strong className="font-medium text-foreground">AI-generated</strong>.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/demo">
                  Open the COX-2 case study
                  <ArrowRight className="ml-1.5 size-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/register">Create a workspace</Link>
              </Button>
            </div>
            <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              {sources.join(" · ")}
            </p>
          </div>

          {/* Real product surface, not a generic dashboard */}
          <div className="animate-fade-up lg:pl-4 [animation-delay:80ms]">
            <div className="rounded-lg border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                    Project
                  </p>
                  <p className="text-[13px] font-medium">COX-2 natural compound exploration</p>
                </div>
                <span className="rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  Homo sapiens · 9606
                </span>
              </div>

              <div className="grid grid-cols-4 divide-x border-b text-center">
                {[
                  ["Data", "mapped"],
                  ["Network", "211 edges"],
                  ["Structures", "5KIR"],
                  ["Docking", "18 poses"],
                ].map(([label, value]) => (
                  <div key={label} className="px-2 py-2.5">
                    <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      {label}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-foreground">{value}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold">PTGS2</span>
                      <EvidenceBadge kind="computed" />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Prostaglandin-endoperoxide synthase 2 · rank 5
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-semibold tabular-nums">95.7</p>
                    <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      score / 100
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                  {[
                    ["Pathway", 25, 0.25, "bg-chart-1"],
                    ["Network", 20, 0.2, "bg-chart-3"],
                    ["Literature", 20, 0.2, "bg-chart-2"],
                  ].map(([label, weight, value, color]) => (
                    <div key={label as string} className="grid grid-cols-[64px_1fr_34px] items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">{label}</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-border">
                        <div
                          className={`h-full ${color as string}`}
                          style={{ width: `${Math.round(Number(value) * 100 * 3.1)}%` }}
                        />
                      </div>
                      <span className="text-right font-mono text-[9px] text-muted-foreground">
                        {weight}%
                      </span>
                    </div>
                  ))}
                  <p className="pt-1 font-mono text-[9px] text-warning">
                    evidence coverage 65% · expression component unavailable
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-md border border-evidence-predicted/30 bg-evidence-predicted/5 px-3 py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px]">Vina · rofecoxib control</span>
                      <EvidenceBadge kind="predicted" />
                    </div>
                    <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                      redocking RMSD 0.83 Å · box from RCX · seed 42
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums">−10.18</span>
                </div>

                <div className="flex items-center justify-between">
                  <StatusChip status="succeeded" />
                  <p className="font-mono text-[9px] text-muted-foreground">
                    manifest · SHA-256 · 6 sources
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-2 text-right font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
              Live case study · real Vina output
            </p>
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section className="cv-auto mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="mb-10 max-w-2xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
            The workflow
          </p>
          <h2 className="mt-2 text-[28px] font-semibold tracking-tight sm:text-[34px]">
            One path. Four kinds of evidence. No silent steps.
          </h2>
          <p className="mt-3 text-[14px] leading-6 text-muted-foreground">
            Every stage writes an immutable analysis run — inputs, hashes,
            provider versions, parameters and outputs — so another researcher can
            reconstruct what happened.
          </p>
        </div>
        <div className="grid gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <div key={step.title} className="bg-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <step.icon className="size-4 text-primary" aria-hidden />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
                  0{index + 1} · {step.tag}
                </span>
              </div>
              <h3 className="text-[13px] font-semibold">{step.title}</h3>
              <p className="mt-1.5 text-[12px] leading-5 text-muted-foreground">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Principles */}
      <section className="cv-auto border-y bg-muted/25">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:py-20">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              Built to be challenged
            </p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-tight sm:text-[34px]">
              A dashboard that knows what it does not know.
            </h2>
            <p className="mt-3 text-[14px] leading-6 text-muted-foreground">
              The interesting part of computational biology is not the score. It is
              the distance between the score and the evidence — and saying that
              distance out loud.
            </p>
            <ResearchDisclaimer className="mt-6">
              Vina scores are not Kd, IC50, or proof of inhibition. STRING edges
              are associations, not physical binding. The interface says so next to
              every result.
            </ResearchDisclaimer>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: ShieldCheck,
                title: "Evidence coverage, not confidence",
                body: "Missing modalities are shown, not imputed. Weights renormalise and the app says exactly which 35% is absent.",
              },
              {
                icon: FileCheck2,
                title: "A manifest, not a memory",
                body: "Input hashes, provider releases, engine version, seed, parameters and artifact checksums travel with the report.",
              },
              {
                icon: GitBranch,
                title: "Ambiguity is a first-class state",
                body: "One-to-many mappings, unverified ligands and chain choices require a human decision that is recorded.",
              },
              {
                icon: Move3d,
                title: "Poses you can inspect",
                body: "The binding box, selected chain, co-crystal control and pose are visible in 3D — next to the parameters that made them.",
              },
            ].map((item) => (
              <div key={item.title} className="rounded-md border bg-card p-4">
                <item.icon className="size-4 text-primary" aria-hidden />
                <h3 className="mt-3 text-[13px] font-semibold">{item.title}</h3>
                <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Case study */}
      <section className="cv-auto mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <div className="grid gap-8 rounded-lg border bg-card p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              Worked example
            </p>
            <h2 className="mt-2 text-[26px] font-semibold tracking-tight sm:text-[32px]">
              COX-2 and natural compounds, end to end.
            </h2>
            <p className="mt-3 max-w-xl text-[14px] leading-6 text-muted-foreground">
              Inspect a complete project: a COX-2–centred gene panel, STRING
              network, Reactome enrichment, a transparent target ranking, the
              5KIR structure, PubChem ligand identities, a Vina docking run with
              its rofecoxib redocking control, and the exported manifest.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["PTGS2", "5KIR", "rofecoxib", "curcumin", "RMSD 0.83 Å"].map((item) => (
                <span
                  key={item}
                  className="rounded-sm border bg-muted/40 px-2 py-1 font-mono text-[10px] text-muted-foreground"
                >
                  {item}
                </span>
              ))}
            </div>
            <Button asChild className="mt-6" variant="outline">
              <Link href="/demo">
                Inspect the case study
                <ArrowRight className="ml-1.5 size-4" aria-hidden />
              </Link>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
            {[
              ["24", "genes mapped"],
              ["24", "pathways enriched"],
              ["6", "compounds curated"],
              ["18", "poses inspected"],
            ].map(([value, label]) => (
              <div key={label} className="bg-card p-5">
                <p className="font-mono text-3xl font-medium tabular-nums">{value}</p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
