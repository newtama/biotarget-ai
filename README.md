# BioTarget AI

**An evidence-traceable workbench for target prioritisation and structure-based docking hypotheses.**

From a disease gene list to a defensible shortlist: identifier mapping, STRING association
networks, Reactome enrichment, a transparent target ranking, RCSB structures, PubChem compounds,
AutoDock Vina docking, an interactive 3D pose view, and a reproducible report + manifest.

> Research use only. Computational predictions are exploratory. Docking scores are not
> experimental binding affinities or proof of inhibition. Do not upload patient-identifiable data.

---

## What is implemented

| Area | Implemented |
|---|---|
| Projects | Create, rename, archive, delete; per-project question and organism; ownership enforced |
| Import | Paste or CSV/TSV upload; delimiter/header detection; preview; row-level validation; SHA-256; dataset typing |
| Mapping | MyGene.info with exact protein-coding preference; accepted/ambiguous/unmapped/excluded; human review; CSV export |
| Evidence | STRING network (threshold configurable), Reactome over-representation with hit genes, Europe PMC counts |
| Ranking | Versioned rubric (35/25/20/20), coverage renormalisation, warnings, sensitivity under three weight sets |
| Structures | RCSB search, metadata, chain selection, ligand list, private PDB artifact, 3Dmol viewer |
| Compounds | PubChem name/CID/SMILES/InChIKey search, InChIKey dedupe, roles (exploratory/reference/control) |
| Docking | Postgres-backed queue, isolated Python worker, Meeko/RDKit preparation, Vina, stored box/seed/params, per-ligand failure, pose viewer, distance-based contacts, redocking RMSD |
| Reports | Printable HTML report, JSON manifest, CSV mappings; immutable run history |
| AI | Optional read-only explainer with server-side citation validation (disabled without a key) |
| Operations | Job queue, job events, audit trail, provider versions, system page, account/project deletion |
| Public | Landing page, read-only COX-2 case study, methods/limitations, about, privacy, terms, sitemap/robots |

**Deliberately deferred to v1.1:** live GEO accession import, DESeq2 on raw counts, batch screening,
team collaboration, AlphaFold models, ADMET, molecular dynamics, literature curation.

---

## Stack

- Next.js 16 (App Router) · React 19 · TypeScript
- Tailwind CSS v4 · shadcn/ui · Lucide
- PostgreSQL · Drizzle ORM (generate + migrate; never push)
- Better Auth (email/password)
- AI SDK + OpenRouter (optional)
- Python 3.12 · Meeko 0.8 · RDKit · AutoDock Vina 1.2.7
- 3Dmol.js · Recharts · d3-force
- Vitest (unit) · Playwright (E2E + responsive) · Lighthouse

---

## Architecture

```
Browser
  │
  ▼
Next.js (server components + server actions)
  │  provider adapters (STRING, Reactome, RCSB, PubChem, Europe PMC, MyGene)
  │  job creation, ownership checks, provenance, reports
  ▼
PostgreSQL ── jobs / job_events (durable queue, FOR UPDATE SKIP LOCKED)
  ▲
  │
Worker (tsx scripts/worker.ts)
  │  claims one job, writes an immutable analysis run
  ▼
Python (workers/docking)
  receptor prep → ligand prep → Vina → pose export → contacts → redocking RMSD
  │
  ▼
Private artifacts (.data/artifacts locally; swap for S3/R2 in production)
```

The web process never runs docking. Provider calls happen server-side only. Every run stores its
input hash, provider release, parameters, tool versions and timestamps.

---

## Quick start

### Requirements

- Node.js 24+ and pnpm 11+
- PostgreSQL 16/17 (Docker Compose, Neon, or a local install)
- Python 3.12 + [uv](https://docs.astral.sh/uv/) for the docking worker
- AutoDock Vina 1.2.7 binary for your platform (see below)

### 1. Install

```bash
pnpm install
```

### 2. Configure

```bash
cp .env.example .env
```

Set `POSTGRES_URL` and a random `BETTER_AUTH_SECRET` (32+ chars). `OPENROUTER_API_KEY` is optional.

### 3. Start PostgreSQL

Docker:

```bash
docker compose up -d
```

or use a hosted Postgres and put its pooled URL in `.env`.

On the Windows machine this prototype was built on, a portable PostgreSQL lives in `.dev/`
(gitignored). If it exists:

```bash
pnpm db:local:start
```

### 4. Migrate and seed

```bash
pnpm db:migrate
pnpm seed
```

`pnpm seed` builds the read-only COX-2 case study from `src/lib/fixtures/coX2-demo.json`.
The fixture is generated from live public sources by `pnpm tsx scripts/build-demo-fixture.ts`.

### 5. Run the app and the worker

```bash
pnpm dev:all
```

Open <http://localhost:3000>. `dev:all` runs Next.js and the queue worker together. If you only
need the web app, `pnpm dev` works; docking jobs will stay queued until a worker is running.

### 6. Python worker (first time only)

```bash
cd workers/docking
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe meeko rdkit scipy gemmi spyrmsd
mkdir -p bin
curl -L -o bin/vina.exe https://github.com/forlilab/AutoDock-Vina/releases/download/v1.2.7/vina_1.2.7_win.exe
```

Linux/macOS: download the matching Vina binary into `workers/docking/bin/` and name it `vina`.
The worker resolves Python at `workers/docking/.venv/...` or `DOCKING_PYTHON`.

---

## The COX-2 case study

`/demo` is public and read-only. It is seeded with real outputs:

- a 24-gene curated inflammation / prostaglandin panel (declared as a gene list, not a DEG result)
- MyGene.info mapping, all accepted
- 25 STRING nodes / 211 edges at required score 400
- 24 Reactome pathways with per-pathway hit genes
- Europe PMC literature counts
- a transparent ranking where **TNF ranks first and PTGS2 ranks fifth** — the case study keeps that
  result and documents why COX-2 is still inspected for the research question
- PDB **5KIR** (rofecoxib-bound COX-2), chain A
- six PubChem compounds: curcumin, demethoxycurcumin, bisdemethoxycurcumin, xanthorrhizol,
  celecoxib (reference) and rofecoxib (co-crystal control)
- a Vina job with a box derived from RCX, 9 poses per ligand, and a **redocking RMSD of 0.825 Å**
- a report and manifest

The demo proves the whole workflow without calling providers at view time.

---

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Next.js only |
| `pnpm dev:all` | Next.js + queue worker |
| `pnpm worker` | Worker only |
| `pnpm build` | Migrate + production build |
| `pnpm check` | Lint + typecheck |
| `pnpm test` | Vitest |
| `pnpm e2e` | Playwright setup, responsive and full workflow smoke |
| `pnpm perf` | Lighthouse performance/accessibility/SEO audit |
| `pnpm seed` | Rebuild the demo project |
| `pnpm db:generate` | Generate a migration after a schema edit |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:local:start` / `stop` | Portable local PostgreSQL (Windows) |

**Never run `drizzle-kit push`.** Schema changes always go through `db:generate` then `db:migrate`.

---

## Data model (summary)

- `projects` → owns everything; `is_demo` marks the read-only case study
- `data_assets` → files with SHA-256, size, MIME, source, retrieval date
- `gene_mappings` → input identifier, canonical IDs, status, source/version, review decision
- `analysis_runs` → immutable runs with config, tool versions, input hash, provenance, summaries
- `network_nodes` / `network_edges`, `pathway_results`, `literature_counts`, `target_rankings`
- `protein_structures`, `compounds`, `docking_jobs`, `docking_results`
- `reports` → HTML/PDF/JSON export records + manifest
- `jobs` / `job_events` → durable queue and append-only transition log
- `provider_cache` → cached provider payloads with TTL and release
- `audit_events` → sensitive actions

UUID primary keys everywhere except Better Auth tables, which stay `text`.

---

## Scientific guardrails

- A curated gene list never produces expression or significance claims. The ranking reports
  evidence coverage and leaves the missing weight out of the denominator.
- DEG inputs must carry their own log2 fold-change and adjusted p-value; p-values are not recomputed.
- The composite is a **versioned rubric**, not a trained predictor and never a probability.
- STRING edges are associations, not direct physical binding.
- Vina scores are scoring-function outputs, not Kd/IC50/Ki or proof of inhibition.
- Docking contacts are distance-based (4.5 Å element rules); protonation and bond order are not
  assigned.
- A redocking RMSD below 2 Å is a workflow control, not a universal guarantee.
- Curcumin is a known assay-interference (PAINS) compound; the UI says so.
- AI output is labelled, citation-constrained and dropped when no valid citation exists.
- Uploaded text is data, never instructions.

See `/methods` for the full methods and limitations page.

---

## Testing

```bash
pnpm test        # scoring, tabular parsing, manifest, provider adapters
pnpm check       # eslint + tsc
pnpm build       # production build + migrations
pnpm e2e         # requires pnpm start (or pnpm dev) and pnpm worker
pnpm perf        # requires Google Chrome; writes .data/lighthouse/*.json
```

Provider tests mock `fetch`, so CI does not hit public APIs. The demo fixture is deterministic and
can be rebuilt with `scripts/build-demo-fixture.ts`.

Playwright creates a dedicated E2E account, cleans previous `E2E smoke` projects, and stores its
session state under `e2e/.auth/` (gitignored). The smoke test covers signup/login → import → mapping
→ evidence → 5KIR selection → PubChem compounds → Vina docking → report/manifest. The responsive
test checks `/`, `/demo`, dashboard, projects, project overview, data, settings and system at
360, 768 and 1280 px for horizontal overflow, saving screenshots under `e2e/screenshots/`.

The Lighthouse harness reads the Playwright cookie to audit an authenticated project page. Set
`CHROME_PATH` if Chrome is not at the default Windows location.

---

## Verification

The v1 slice was verified on 27 November 2026 with the real providers and the local Vina worker:

- `pnpm test` — 76 unit tests pass (scoring, tabular parsing, manifest, provider adapters, PDB geometry).
- `pnpm check` — ESLint and `tsc --noEmit` pass.
- `pnpm build` — production build succeeds with all routes.
- `pnpm e2e` — 3 Playwright tests pass: setup, responsive 360/768/1280 with **no horizontal
  overflow** on eight pages, and the full signup → import → evidence → structure → compounds →
  docking → report flow with **no 4xx responses or console errors**.
- `pnpm perf` — Lighthouse on the production build. Clean runs: home **96 desktop / 78–85 mobile**,
  demo **71–83**, authenticated project **84–89**; LCP **0.8–1.5 s**, CLS **0–0.002**. Accessibility,
  best practices and SEO are **100** on public pages. The authenticated project page reports SEO 63
  because `robots.txt` intentionally disallows `/projects/`; that page is not meant to be indexed.
  Absolute scores vary with machine load, so the report includes the full metric set rather than a
  single headline number.
- Performance changes that came out of the audit: native header menus instead of Radix dropdowns,
  client-only account state on static marketing pages, local tooltip providers, lazy 3D and network
  visualisation, deferred `d3-force`, and `content-visibility` for long off-screen sections.
- End-to-end: sign up → create project → import a 24-gene panel → 24/24 mappings accepted →
  STRING 25 nodes / 211 edges → Reactome pathways with hit genes → ranking → select 5KIR chain A →
  3D structure renders → PubChem curcumin + rofecoxib → Vina job with 2 ligands × 9 poses →
  redocking RMSD **0.825 Å** → report, JSON manifest and mapping CSV.
- Chaos case: Europe PMC was unavailable during one run. The literature step timed out, the
  pipeline reported **partial**, the ranking omitted the 20% literature component and the report
  recorded the reduced coverage. No value was imputed.

Docker Compose configs are included for deployment. Docker was not available on the build machine,
so the production images were not executed here; the local workflow used a portable PostgreSQL and
the native Python/Vina worker.

## Deployment

Target: a single VPS with Docker Compose (app, worker, Postgres, Caddy). Vercel alone cannot run
AutoDock Vina, so the worker must live on a host with Docker.

1. Copy `.env.example` to `.env`, set a production `POSTGRES_URL`, `BETTER_AUTH_SECRET` and
   `NEXT_PUBLIC_APP_URL`.
2. `docker compose -f docker-compose.prod.yml up -d --build`.
3. Point the domain at Caddy; it provisions TLS.
4. Run `pnpm seed` once inside the web container if you want the public demo project.
5. The web and worker containers share the `.data` volume for private artifacts.

Local and production differ only by environment variables: hosted Postgres, a real domain, and
optionally Vercel Blob/S3 for artifacts. No code path changes.

---

## Licence & attribution

The application code is provided for research and portfolio use. Data and tools keep their own
licences:

- STRING — CC BY 4.0 · https://string-db.org/
- Reactome — CC0 · https://reactome.org/
- RCSB PDB — entry-specific terms · https://www.rcsb.org/
- PubChem — public chemical records · https://pubchem.ncbi.nlm.nih.gov/
- Europe PMC — https://europepmc.org/
- AutoDock Vina — Apache 2.0; cite Eberhardt et al. (2021), DOI 10.1021/acs.jcim.1c00203
- Meeko — https://github.com/forlilab/Meeko · RDKit — BSD-3-Clause

Built on the [Agentic Coding Starter Kit](https://github.com/leonvanzyl/agentic-coding-starter-kit).
