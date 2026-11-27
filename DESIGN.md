# BioTarget AI — Design System

**Direction: Instrument.** A research instrument, not a SaaS dashboard. Warm paper
background, ink typography, one deep-teal accent, hairline rules, tabular figures,
and sharp 4px corners. Density where the science lives; calm where the reading is.

All pages, components, emails, reports, and legal copy follow this document. A
colour, font size, or radius written directly into a component is a bug.

---

## 1. Principles

1. **Evidence outranks decoration.** Every number carries a source and a label.
   No chart without axes, units, and a download.
2. **One accent.** Deep teal is the only brand colour. Copper marks a predicted
   result. Status colours are semantic and never decorative.
3. **Dense, not cramped.** Tables use 36–40px rows, tabular numerals, and sticky
   headers. Long-form reading uses 68–72 characters per line.
4. **Every state is designed.** empty · loading · queued · running · partial ·
   succeeded · failed · cancelled · stale source. No spinner-only screens.
5. **Progressive disclosure.** The guided path is visible; advanced parameters
   live in expandable sections, never in a second "expert mode" app.
6. **Accessible by construction.** Keyboard reachable, visible focus, labels on
   every control, 4.5:1 contrast, status never conveyed by colour alone.

---

## 2. Stack

- Next.js App Router + React 19 + TypeScript
- Tailwind CSS v4, CSS-first tokens in `src/app/globals.css`
- shadcn/ui primitives in `src/components/ui/`
- Lucide icons
- Geist Sans (UI), Geist Mono (identifiers, scores, sequences), Source Serif 4
  (reports and long-form methods only)
- 3Dmol.js loaded dynamically on structure and docking routes
- Recharts for quantitative charts; hand-built SVG for the STRING network

---

## 3. Colour

All values are OKLCH custom properties bridged through `@theme inline`.

| Token | Light | Use |
|---|---|---|
| `background` | `oklch(0.984 0.003 95)` | warm paper |
| `foreground` | `oklch(0.19 0.012 255)` | ink |
| `card` | `oklch(1 0 0)` | raised surfaces |
| `muted` | `oklch(0.955 0.004 95)` | table headers, quiet fills |
| `muted-foreground` | `oklch(0.46 0.012 255)` | secondary text |
| `border` | `oklch(0.895 0.006 95)` | hairline |
| `primary` | `oklch(0.43 0.078 200)` | deep teal, actions |
| `accent` | `oklch(0.935 0.02 200)` | teal tint |
| `destructive` | `oklch(0.55 0.2 27)` | destructive, failed |
| `success` | `oklch(0.52 0.12 150)` | succeeded |
| `warning` | `oklch(0.68 0.14 75)` | caution, partial |
| `info` | `oklch(0.55 0.09 250)` | neutral information |

**Evidence colours** (never used for anything else):

| Evidence | Token | Meaning |
|---|---|---|
| Observed | `--evidence-observed` blue | returned by an external source |
| Computed | `--evidence-computed` teal | produced by our pipeline |
| Predicted | `--evidence-predicted` copper | model / docking output |
| AI | `--evidence-ai` violet | generated narrative |

Charts use `chart-1`…`chart-5` only. Dark mode swaps the same tokens; no
component defines its own palette.

---

## 4. Typography

| Role | Font | Size / weight |
|---|---|---|
| Page title | Geist Sans | 30px / 600, tracking -0.02em |
| Section title | Geist Sans | 20px / 600 |
| Body | Geist Sans | 14px / 400, 1.6 |
| UI label | Geist Sans | 12px / 500, uppercase optional |
| Data / ID / score | Geist Mono | 12–13px, `tabular-nums` |
| Report body | Source Serif 4 | 17px / 400, 1.75 |
| Report heading | Geist Sans | 20px / 600 |

Never use serif in the application chrome. Never use display sizes inside cards.
Numbers right-align in tables. Units sit in the column header, not the cell.

---

## 5. Layout

```
Public:  header 64px · container max-w-6xl · footer
App:     sidebar 232px (lg+) · content max-w-[1400px] · top bar on mobile
Detail:  breadcrumb · title row with status · two-column 2fr/1fr on xl
```

- Page padding: `px-4 sm:px-6 lg:px-8`, vertical `py-6 lg:py-8`.
- Card padding: `p-4` compact, `p-6` reading.
- Grid gap: `gap-4` dense, `gap-6` reading.
- Radius: `rounded-sm` 2px, `rounded-md` 4px (default), `rounded-lg` 6px.
  Never `rounded-full` except avatars and status dots.
- Shadows: none on cards; `shadow-lg` only on dialogs and popovers.

---

## 6. Components

### Evidence badge

Small, quiet, text-first: `OBSERVED`, `COMPUTED`, `PREDICTED`, `AI`. Tinted
background at 12%, coloured text, 11px mono uppercase, 2px radius. Always paired
with a `SourceRef` where a source exists.

### Source reference

Inline button with a link icon and short source label (`STRING 12.5`,
`Reactome`, `PDB 5KIR`). Opens a popover with provider, version, retrieval date,
query, and external URL. Never a bare icon.

### Status chip

Text + dot + icon. `succeeded` green, `running` teal with pulse, `queued` muted,
`failed` red, `partial` amber, `cancelled` grey. No colour-only states.

### Tables

`text-sm`, header `bg-muted/60`, 11px uppercase tracking-wide muted labels,
`border-b` hairlines, numeric columns right-aligned with `tabular-nums`, row
hover `bg-muted/40`, sticky header inside scroll containers. Export and column
controls sit above the table, not inside it.

### Score decomposition

Horizontal stacked bar with four components in chart colours + a coverage line
("evidence coverage 65% — expression missing"). Component rows show value,
weight, contribution, and source. The composite is labelled **score**, never
probability.

### Buttons

Primary: teal solid, 32px height (`h-8`) in dense toolbars, 36px (`h-9`) in forms.
Secondary: outline hairline. Ghost for table row actions. Destructive only for
irreversible actions and always confirmed with the object name typed or a dialog.

### Forms

Label above control, helper text below, error replaces helper in destructive
colour with an icon. Inputs 36px, mono for identifiers. All wizards validate
before enabling "Continue"; no silent partial imports.

---

## 7. Page patterns

- **Landing:** one screen, one claim, a real screenshot of the workflow, the
  COX-2 demo entry, and the scientific disclaimer in the footer. No feature grid
  of twelve cards.
- **Dashboard:** active projects, runs needing attention, provider status strip.
  Empty state teaches the first action.
- **Project overview:** workflow rail (Data → Evidence → Structures → Compounds →
  Docking → Report) with real state per step, plus the research question and
  organism.
- **Import wizard:** paste/upload → type → column mapping → validation summary.
  Row-level errors with line numbers; nothing imports until confirmed.
- **Evidence explorer:** network left, pathway table right, target shortlist
  below. Filters persist in the URL.
- **Docking studio:** receptor/box left, parameters right, job queue bottom.
  The 3D viewer is the main surface, not a thumbnail.
- **Report:** serif body, numbered sections, provenance appendix, print CSS,
  every figure captioned with its source and parameters.

---

## 8. Motion

- 150ms colour/opacity, 200ms transform. No entrance animation on data tables.
- One page-level fade-up on landing and demo headers only.
- `prefers-reduced-motion` disables all of it.

---

## 9. Copy

- Plain, precise, no hype. "Vina score", not "binding affinity". "Associated",
  not "interacts", for STRING edges.
- Every prediction surface carries: *Computational prediction — not experimental
  evidence.*
- Errors say what happened, which input caused it, and the next action.
- The app is English. Dates are `27 Nov 2026`; numbers use `en-GB` formatting.

---

## 10. Definition of done for any screen

- [ ] Empty, loading, error, and success states exist.
- [ ] Keyboard path works; focus visible; labels present.
- [ ] Numbers have units and a source.
- [ ] Uses tokens only — no hard-coded colour, size, or radius.
- [ ] Responsive at 360px, 768px, 1280px.
- [ ] Dark mode checked.
- [ ] No layout shift when data arrives.
