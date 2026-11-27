import { describe, expect, it } from "vitest";
import { DEFAULT_SCORING, type ScoringConfig } from "@/lib/domain/types";
import {
  availableComponents,
  explainWeights,
  scoreTargets,
  type ScoredTarget,
  type ScoringInput,
} from "./scoring";

function byGene(targets: ScoredTarget[], gene: string): ScoredTarget {
  const target = targets.find((candidate) => candidate.gene === gene);
  if (!target) throw new Error(`Missing target ${gene}`);
  return target;
}

function warningCodes(target: ScoredTarget): string[] {
  return target.warnings.map((warning) => warning.code);
}

describe("scoreTargets", () => {
  it("returns an empty ranking for empty input", () => {
    expect(scoreTargets({ genes: [] })).toEqual([]);
    expect(scoreTargets({ genes: ["", "   "] })).toEqual([]);
  });

  it("scores all four components with the documented formulas", () => {
    const input: ScoringInput = {
      genes: ["TP53"],
      expression: new Map([["TP53", { log2FoldChange: -1.5, adjustedPValue: 0.01 }]]),
      pathwayHits: new Map([["TP53", { bestFdr: 0.01, pathwayCount: 3 }]]),
      network: new Map([
        ["TP53", { degree: 5, weightedDegree: 25, maxWeightedDegree: 50 }],
        ["EXTRA", { degree: 10, weightedDegree: 50, maxWeightedDegree: 50 }],
      ]),
      literature: new Map([["TP53", { hitCount: 4, maxHitCount: 10 }]]),
    };

    const [target] = scoreTargets(input);
    expect(target).toBeDefined();
    if (!target) return;

    expect(Object.keys(target.componentScores)).toEqual([
      "expression",
      "pathway",
      "network",
      "literature",
    ]);
    expect(target.componentScores.expression).toBe(61);
    expect(target.componentScores.pathway).toBe(74);
    expect(target.componentScores.network).toBe(50);
    expect(target.componentScores.literature).toBeCloseTo(67.12, 2);

    expect(target.totalScore).toBe(63.27);
    expect(target.evidenceCoverage).toBe(1);
    expect(target.rank).toBe(1);
    expect(warningCodes(target)).toEqual(["SMALL_INPUT"]);

    expect(Object.keys(target.sensitivity)).toEqual(["equal", "expression_heavy", "network_heavy"]);
    expect(target.sensitivity.equal).toBe(63.03);
    expect(target.sensitivity.expression_heavy).toBe(62.87);
    expect(target.sensitivity.network_heavy).toBe(59.57);
  });

  it("renormalises over available components and reports 0.45 coverage", () => {
    const targets = scoreTargets({
      genes: ["TP53"],
      pathwayHits: new Map([["TP53", { bestFdr: 0.01, pathwayCount: 5 }]]),
      literature: new Map([["TP53", { hitCount: 3, maxHitCount: 10 }]]),
    });

    const target = byGene(targets, "TP53");
    expect(target.componentScores).toEqual({
      pathway: 86,
      literature: 57.81,
    });
    expect(target.componentScores.expression).toBeUndefined();
    expect(target.componentScores.network).toBeUndefined();

    expect(target.evidenceCoverage).toBe(0.45);
    expect(target.totalScore).toBe(73.47);
    expect(target.rank).toBe(1);
    expect(warningCodes(target)).toEqual(["LOW_EVIDENCE_COVERAGE", "SMALL_INPUT", "NO_EXPRESSION"]);

    expect(Object.keys(target.sensitivity)).toEqual(["equal", "expression_heavy", "network_heavy"]);
    expect(target.sensitivity.equal).toBe(71.91);
    // Both alternates renormalise the same two available components.
    expect(target.sensitivity.expression_heavy).toBe(73.92);
    expect(target.sensitivity.network_heavy).toBe(73.92);
  });

  it("ranks by total descending and breaks ties by gene ascending", () => {
    const alphabetic = scoreTargets({ genes: ["ZEB1", "TP53", "CDKN1A"] });

    expect(alphabetic.map((target) => target.gene)).toEqual(["CDKN1A", "TP53", "ZEB1"]);
    expect(alphabetic.map((target) => target.rank)).toEqual([1, 2, 3]);
    for (const target of alphabetic) {
      expect(target.totalScore).toBe(0);
      expect(target.evidenceCoverage).toBe(0);
      expect(target.sensitivity).toEqual({
        equal: 0,
        expression_heavy: 0,
        network_heavy: 0,
      });
    }
    expect(warningCodes(alphabetic[0] as ScoredTarget)).toEqual([
      "LOW_EVIDENCE_COVERAGE",
      "SMALL_INPUT",
      "NO_EXPRESSION",
      "NO_LITERATURE",
      "ONE_TO_MANY_RISK",
    ]);

    const scored = scoreTargets({
      genes: ["ALK", "BRAF"],
      expression: new Map([
        ["ALK", { log2FoldChange: 0.5, adjustedPValue: 0.5 }],
        ["BRAF", { log2FoldChange: 2, adjustedPValue: 0.001 }],
      ]),
    });

    expect(scored.map((target) => target.gene)).toEqual(["BRAF", "ALK"]);
    expect(scored.map((target) => target.totalScore)).toEqual([84, 17.41]);
    expect(scored.map((target) => target.rank)).toEqual([1, 2]);
  });

  it("emits the documented warning codes with their severities", () => {
    const targets = scoreTargets({
      genes: ["HUB", "LEAF"],
      network: new Map([
        ["HUB", { degree: 10, weightedDegree: 100, maxWeightedDegree: 100 }],
        ["LEAF", { degree: 2, weightedDegree: 20, maxWeightedDegree: 100 }],
      ]),
    });

    const hub = byGene(targets, "HUB");
    expect(warningCodes(hub)).toEqual([
      "LOW_EVIDENCE_COVERAGE",
      "HUB_BIAS",
      "SMALL_INPUT",
      "NO_EXPRESSION",
      "NO_LITERATURE",
      "ONE_TO_MANY_RISK",
    ]);
    expect(hub.warnings.find((warning) => warning.code === "LOW_EVIDENCE_COVERAGE")?.severity).toBe(
      "risk"
    );
    expect(hub.warnings.find((warning) => warning.code === "HUB_BIAS")?.severity).toBe("caution");
    expect(hub.warnings.find((warning) => warning.code === "NO_EXPRESSION")?.severity).toBe("info");

    expect(warningCodes(byGene(targets, "LEAF"))).toEqual([
      "LOW_EVIDENCE_COVERAGE",
      "SMALL_INPUT",
      "NO_EXPRESSION",
      "NO_LITERATURE",
      "ONE_TO_MANY_RISK",
    ]);
  });

  it("does not flag hub bias when the maximum degree is zero", () => {
    const targets = scoreTargets({
      genes: ["TP53"],
      network: new Map([["TP53", { degree: 0, weightedDegree: 0, maxWeightedDegree: 0 }]]),
    });

    expect(warningCodes(byGene(targets, "TP53"))).not.toContain("HUB_BIAS");
  });

  it("clamps every component at 100", () => {
    const targets = scoreTargets({
      genes: ["MAX"],
      expression: new Map([["MAX", { log2FoldChange: 100, adjustedPValue: 0 }]]),
      pathwayHits: new Map([["MAX", { bestFdr: 0, pathwayCount: 100 }]]),
      network: new Map([["MAX", { degree: 500, weightedDegree: 500, maxWeightedDegree: 100 }]]),
      literature: new Map([["MAX", { hitCount: 1000, maxHitCount: 10 }]]),
    });

    const target = byGene(targets, "MAX");
    expect(target.componentScores).toEqual({
      expression: 100,
      pathway: 100,
      network: 100,
      literature: 100,
    });
    expect(target.totalScore).toBe(100);
    expect(target.sensitivity).toEqual({
      equal: 100,
      expression_heavy: 100,
      network_heavy: 100,
    });
  });

  it("omits components with invalid evidence instead of scoring them as zero", () => {
    const input: ScoringInput = {
      genes: ["TP53"],
      expression: new Map([["TP53", { log2FoldChange: Number.NaN, adjustedPValue: 0.01 }]]),
      literature: new Map([["TP53", { hitCount: 5, maxHitCount: 0 }]]),
    };

    const [target] = scoreTargets(input);
    expect(target).toBeDefined();
    if (!target) return;

    expect(target.componentScores).toEqual({});
    expect(target.evidenceCoverage).toBe(0);
    expect(target.totalScore).toBe(0);
    expect(availableComponents(input)).toEqual([]);
  });

  it("uses the network degree fallback when no weighted maximum is available", () => {
    const targets = scoreTargets({
      genes: ["TP53"],
      network: new Map([["TP53", { degree: 8, weightedDegree: 8, maxWeightedDegree: 0 }]]),
    });

    expect(byGene(targets, "TP53").componentScores.network).toBe(100);
  });

  it("applies the small-input threshold at ten genes", () => {
    const ten = Array.from({ length: 10 }, (_, index) => `G${index}`);
    const expression = new Map(
      ten.map((gene) => [gene, { log2FoldChange: 1, adjustedPValue: 0.01 }] as const)
    );

    const enough = scoreTargets({ genes: ten, expression });
    expect(warningCodes(enough[0] as ScoredTarget)).not.toContain("SMALL_INPUT");

    const nine = scoreTargets({ genes: ten.slice(0, 9), expression });
    expect(warningCodes(nine[0] as ScoredTarget)).toContain("SMALL_INPUT");
  });

  it("clamps evidence coverage at one when weights exceed the unit interval", () => {
    const config: ScoringConfig = {
      ...DEFAULT_SCORING,
      version: "test-weights",
      weights: { expression: 0.8, pathway: 0.8, network: 0, literature: 0 },
    };

    const targets = scoreTargets({
      genes: ["TP53"],
      expression: new Map([["TP53", { log2FoldChange: 2, adjustedPValue: 0 }]]),
      pathwayHits: new Map([["TP53", { bestFdr: 0, pathwayCount: 5 }]]),
      config,
    });

    expect(byGene(targets, "TP53").evidenceCoverage).toBe(1);
    expect(byGene(targets, "TP53").totalScore).toBe(100);
  });
});

describe("availableComponents", () => {
  it("returns scoreable components in canonical order", () => {
    const input: ScoringInput = {
      genes: ["TP53", "BAD", "BRCA1", "MISSING"],
      expression: new Map([
        ["TP53", { log2FoldChange: 1, adjustedPValue: 0.01 }],
        ["BAD", { log2FoldChange: 1, adjustedPValue: Number.NaN }],
      ]),
      pathwayHits: new Map([["BRCA1", { bestFdr: 0.01, pathwayCount: 2 }]]),
    };

    expect(availableComponents(input)).toEqual(["expression", "pathway"]);
  });

  it("returns an empty list when no genes are supplied", () => {
    expect(availableComponents({ genes: [] })).toEqual([]);
  });
});

describe("explainWeights", () => {
  it("states normalised percentages and that the score is not a probability", () => {
    const explanation = explainWeights(DEFAULT_SCORING);

    expect(explanation).toContain("expression 35%");
    expect(explanation).toContain("pathway 25%");
    expect(explanation).toContain("network 20%");
    expect(explanation).toContain("literature 20%");
    expect(explanation).toContain("not a probability");
  });

  it("handles a rubric with no positive weights", () => {
    const config: ScoringConfig = {
      ...DEFAULT_SCORING,
      weights: { expression: 0, pathway: 0, network: 0, literature: 0 },
    };

    expect(explainWeights(config)).toContain("no positive component weights");
  });
});
