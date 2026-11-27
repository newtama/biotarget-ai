/**
 * Deterministic evidence rubric for BioTarget AI.
 *
 * Every score is produced by the fixed formulas below. The rubric is not a
 * trained model, and a composite is never a probability of target validity: it
 * only summarises the evidence that happens to be available. Missing
 * components are omitted and their weights leave the denominator, so a score
 * is only meaningful alongside its evidence coverage.
 */

import {
  DEFAULT_SCORING,
  type ComponentScores,
  type ScoreWeights,
  type ScoringConfig,
  type TargetWarning,
} from "@/lib/domain/types";

export interface ScoringInput {
  /** Mapped gene symbols; duplicates and blank entries are ignored. */
  genes: string[];
  expression?: Map<string, { log2FoldChange: number; adjustedPValue: number }>;
  pathwayHits?: Map<string, { bestFdr: number; pathwayCount: number }>;
  network?: Map<string, { degree: number; weightedDegree: number; maxWeightedDegree: number }>;
  literature?: Map<string, { hitCount: number; maxHitCount: number }>;
  config?: ScoringConfig;
}

export interface ScoredTarget {
  gene: string;
  totalScore: number;
  componentScores: ComponentScores;
  evidenceCoverage: number;
  rank: number;
  warnings: TargetWarning[];
  sensitivity: Record<string, number>;
}

type ComponentKey = keyof ScoreWeights;
type ComponentValues = Partial<Record<ComponentKey, number>>;

/** Canonical order used for components, explanations and the UI. */
const COMPONENT_ORDER: readonly ComponentKey[] = ["expression", "pathway", "network", "literature"];

const EQUAL_WEIGHTS: ScoreWeights = {
  expression: 0.25,
  pathway: 0.25,
  network: 0.25,
  literature: 0.25,
};

const EXPRESSION_HEAVY_WEIGHTS: ScoreWeights = {
  expression: 0.5,
  pathway: 0.2,
  network: 0.15,
  literature: 0.15,
};

const NETWORK_HEAVY_WEIGHTS: ScoreWeights = {
  expression: 0.2,
  pathway: 0.2,
  network: 0.45,
  literature: 0.15,
};

/** Sensitivity scenarios are kept explicit so reports can name each one. */
const ALTERNATE_SCENARIOS: ReadonlyArray<{ key: string; weights: ScoreWeights }> = [
  { key: "equal", weights: EQUAL_WEIGHTS },
  { key: "expression_heavy", weights: EXPRESSION_HEAVY_WEIGHTS },
  { key: "network_heavy", weights: NETWORK_HEAVY_WEIGHTS },
];

const SEVERITY_ORDER: Record<TargetWarning["severity"], number> = {
  risk: 0,
  caution: 1,
  info: 2,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function round(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function round2(value: number): number {
  return round(value, 2);
}

function round4(value: number): number {
  return round(value, 4);
}

/** Codepoint comparison keeps tie-breaks independent of locale/ICU data. */
function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Removes blank entries and exact duplicates while preserving input order. */
function uniqueGenes(genes: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const gene of genes) {
    if (typeof gene !== "string" || gene.trim() === "") continue;
    if (seen.has(gene)) continue;
    seen.add(gene);
    result.push(gene);
  }
  return result;
}

/**
 * Expression evidence: effect magnitude carries 60%, significance 40%.
 * A non-finite value cannot be scored, so the component is omitted rather
 * than guessed. A p-value of zero is treated as the mathematical limit.
 */
function expressionScore(gene: string, expression: ScoringInput["expression"]): number | undefined {
  if (!expression) return undefined;
  const entry = expression.get(gene);
  if (!entry) return undefined;
  if (!Number.isFinite(entry.log2FoldChange)) return undefined;
  if (!Number.isFinite(entry.adjustedPValue)) return undefined;

  const magnitude = Math.min(1, Math.abs(entry.log2FoldChange) / 2);
  const significance =
    entry.adjustedPValue <= 0 ? 1 : Math.min(1, -Math.log10(entry.adjustedPValue) / 5);

  return clamp(100 * (0.6 * magnitude + 0.4 * significance), 0, 100);
}

/**
 * Pathway evidence: enrichment strength carries 70%, breadth (number of
 * pathways) 30%. An FDR at or above 0.05 contributes nothing but the
 * component remains available because the gene was found in the map.
 */
function pathwayScore(gene: string, pathwayHits: ScoringInput["pathwayHits"]): number | undefined {
  if (!pathwayHits) return undefined;
  const entry = pathwayHits.get(gene);
  if (!entry) return undefined;

  const fdr = Number.isFinite(entry.bestFdr) ? Math.max(0, entry.bestFdr) : Number.NaN;
  const fdrTerm = Number.isFinite(fdr) ? Math.max(0, 1 - fdr / 0.05) : 0;
  const countTerm = Number.isFinite(entry.pathwayCount)
    ? Math.min(1, Math.max(0, entry.pathwayCount) / 5)
    : 0;

  return clamp(100 * (0.7 * fdrTerm + 0.3 * countTerm), 0, 100);
}

/**
 * Network evidence: weighted degree normalised by the largest weighted degree
 * in the network. Falls back to plain degree when the weight scale is absent.
 */
function networkScore(gene: string, network: ScoringInput["network"]): number | undefined {
  if (!network) return undefined;
  const entry = network.get(gene);
  if (!entry) return undefined;

  const denominator =
    Number.isFinite(entry.maxWeightedDegree) && entry.maxWeightedDegree > 0
      ? entry.maxWeightedDegree
      : entry.degree;
  const numerator = Number.isFinite(entry.weightedDegree) ? entry.weightedDegree : 0;

  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return clamp((100 * numerator) / denominator, 0, 100);
}

/**
 * Literature evidence: logarithmic compression of the hit count against the
 * largest hit count in the corpus. Requires a positive denominator.
 */
function literatureScore(gene: string, literature: ScoringInput["literature"]): number | undefined {
  if (!literature) return undefined;
  const entry = literature.get(gene);
  if (!entry) return undefined;
  if (!Number.isFinite(entry.maxHitCount) || entry.maxHitCount <= 0) return undefined;

  const hits = Number.isFinite(entry.hitCount) ? Math.max(0, entry.hitCount) : 0;
  const ratio = Math.min(1, Math.log1p(hits) / Math.log1p(entry.maxHitCount));
  return clamp(100 * ratio, 0, 100);
}

/** Collects every component that can be scored for one gene. */
function componentValues(gene: string, input: ScoringInput): ComponentValues {
  const values: ComponentValues = {};

  const expression = expressionScore(gene, input.expression);
  if (expression !== undefined) values.expression = expression;

  const pathway = pathwayScore(gene, input.pathwayHits);
  if (pathway !== undefined) values.pathway = pathway;

  const network = networkScore(gene, input.network);
  if (network !== undefined) values.network = network;

  const literature = literatureScore(gene, input.literature);
  if (literature !== undefined) values.literature = literature;

  return values;
}

/** Weighted mean over available components only. */
function weightedTotal(values: ComponentValues, weights: ScoreWeights): number {
  let numerator = 0;
  let denominator = 0;

  for (const key of COMPONENT_ORDER) {
    const score = values[key];
    if (score === undefined) continue;
    const weight = weights[key];
    numerator += score * weight;
    denominator += weight;
  }

  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return clamp(numerator / denominator, 0, 100);
}

/** Sum of weights backing the available components, clamped to 0..1. */
function evidenceCoverage(values: ComponentValues, weights: ScoreWeights): number {
  let total = 0;
  for (const key of COMPONENT_ORDER) {
    if (values[key] !== undefined) total += weights[key];
  }
  return clamp(total, 0, 1);
}

/** Rounds component scores for display while retaining deterministic output. */
function buildComponentScores(values: ComponentValues): ComponentScores {
  const scores: ComponentScores = {};
  for (const key of COMPONENT_ORDER) {
    const value = values[key];
    if (value !== undefined) scores[key] = round2(value);
  }
  return scores;
}

function maximumDegree(network: ScoringInput["network"]): number {
  if (!network) return 0;
  let maximum = 0;
  for (const entry of network.values()) {
    if (Number.isFinite(entry.degree) && entry.degree > maximum) maximum = entry.degree;
  }
  return maximum;
}

function sortWarnings(warnings: TargetWarning[]): TargetWarning[] {
  return [...warnings].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || compareStrings(a.code, b.code)
  );
}

/**
 * Components that can be scored for at least one supplied gene, in canonical
 * order. Useful for explaining which parts of the rubric are active.
 */
export function availableComponents(input: ScoringInput): Array<keyof ScoreWeights> {
  const active = new Set<ComponentKey>();

  for (const gene of uniqueGenes(input.genes)) {
    const values = componentValues(gene, input);
    for (const key of COMPONENT_ORDER) {
      if (values[key] !== undefined) active.add(key);
    }
  }

  return COMPONENT_ORDER.filter((key) => active.has(key));
}

/**
 * Scores and ranks every gene.
 *
 * Weights renormalise over the components available for that gene, so missing
 * evidence lowers `evidenceCoverage` instead of silently awarding zero points.
 * The result is a ranking device, not a probability.
 */
export function scoreTargets(input: ScoringInput): ScoredTarget[] {
  const genes = uniqueGenes(input.genes);
  if (genes.length === 0) return [];

  const weights = (input.config ?? DEFAULT_SCORING).weights;
  const maxDegree = maximumDegree(input.network);

  const sharedWarnings: TargetWarning[] = [];
  if (genes.length < 10) {
    sharedWarnings.push({
      code: "SMALL_INPUT",
      severity: "caution",
      message: "Fewer than 10 genes were supplied; rank stability is limited.",
    });
  }
  if (!input.expression || input.expression.size === 0) {
    sharedWarnings.push({
      code: "NO_EXPRESSION",
      severity: "info",
      message: "No expression data is available; the expression component is omitted.",
    });
  }
  if (!input.literature) {
    sharedWarnings.push({
      code: "NO_LITERATURE",
      severity: "info",
      message: "No literature data is available; the literature component is omitted.",
    });
  }
  if (!input.pathwayHits || input.pathwayHits.size === 0) {
    sharedWarnings.push({
      code: "ONE_TO_MANY_RISK",
      severity: "info",
      message: "No pathway evidence is available, so one-to-many mapping risk cannot be assessed.",
    });
  }

  const scored = genes.map((gene): ScoredTarget => {
    const values = componentValues(gene, input);
    const rawCoverage = evidenceCoverage(values, weights);
    const coverage = round4(rawCoverage);
    const warnings = [...sharedWarnings];

    if (rawCoverage < 0.5) {
      warnings.push({
        code: "LOW_EVIDENCE_COVERAGE",
        severity: "risk",
        message:
          "Less than half of the rubric weight is supported by available evidence; treat the composite as provisional.",
      });
    }

    const networkEntry = input.network?.get(gene);
    if (
      networkEntry &&
      maxDegree > 0 &&
      Number.isFinite(networkEntry.degree) &&
      networkEntry.degree >= 0.9 * maxDegree
    ) {
      warnings.push({
        code: "HUB_BIAS",
        severity: "caution",
        message: `Network degree ${networkEntry.degree} is at least 90% of the maximum degree, so the network component may dominate.`,
      });
    }

    const sensitivity: Record<string, number> = {};
    for (const scenario of ALTERNATE_SCENARIOS) {
      sensitivity[scenario.key] = round2(weightedTotal(values, scenario.weights));
    }

    return {
      gene,
      totalScore: round2(weightedTotal(values, weights)),
      componentScores: buildComponentScores(values),
      evidenceCoverage: coverage,
      rank: 0,
      warnings: sortWarnings(warnings),
      sensitivity,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore || compareStrings(a.gene, b.gene));
  for (let index = 0; index < scored.length; index += 1) {
    const target = scored[index];
    if (target) target.rank = index + 1;
  }

  return scored;
}

/** Human-readable weight explanation for tooltips and report appendices. */
export function explainWeights(config: ScoringConfig): string {
  const positive: Record<ComponentKey, number> = {
    expression: Math.max(0, config.weights.expression),
    pathway: Math.max(0, config.weights.pathway),
    network: Math.max(0, config.weights.network),
    literature: Math.max(0, config.weights.literature),
  };
  const total = positive.expression + positive.pathway + positive.network + positive.literature;

  if (!(total > 0)) {
    return `${config.name} (${config.version}) defines no positive component weights, so no composite can be computed. ${config.description}`;
  }

  const parts = COMPONENT_ORDER.map((key) => {
    const percent = round2((positive[key] / total) * 100);
    return `${key} ${percent}%`;
  });

  return `${config.name} (${config.version}): ${parts.join(", ")}. Missing components are removed and the remaining weights renormalise; the composite is a weighted evidence summary, not a probability of target validity. ${config.description}`;
}
