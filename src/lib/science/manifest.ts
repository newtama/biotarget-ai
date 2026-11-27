/**
 * Reproducibility manifest for exported reports.
 *
 * A manifest records exactly which runs, assets, provider versions and scoring
 * rubric produced a report. Ordering is normalised so two equivalent reports
 * generate byte-identical manifests, and the checksum is taken over stable
 * JSON (recursively sorted object keys) rather than the insertion order of
 * JavaScript objects.
 */

import { createHash } from "crypto";
import type { ReportManifest, ScoringConfig } from "@/lib/domain/types";

export interface BuildManifestInput {
  project: { id: string; name: string; organism: string };
  runs: ReportManifest["runs"];
  assets: ReportManifest["assets"];
  providerVersions: Record<string, string>;
  scoring: ScoringConfig;
  appVersion?: string;
  now?: Date;
}

const SCHEMA_VERSION = "biotarget.manifest/1.0";
const DEFAULT_APP = "biotarget-ai";

/** Codepoint comparison avoids locale-dependent ordering. */
function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function byId(a: { id: string }, b: { id: string }): number {
  return compareStrings(a.id, b.id);
}

/**
 * Recursively copies a JSON-like value with object keys sorted. Arrays keep
 * their order because order is meaningful for runs and assets.
 */
function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => stableValue(entry));

  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};

    for (const key of Object.keys(record).sort(compareStrings)) {
      const entry = record[key];
      if (entry !== undefined) sorted[key] = stableValue(entry);
    }

    return sorted;
  }

  return value;
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

/**
 * Builds a normalised manifest.
 *
 * Runs and assets are sorted by id and provider version keys are sorted so the
 * same scientific inputs always serialise in the same order, regardless of how
 * they were fetched from the database.
 */
export function buildManifest(input: BuildManifestInput): ReportManifest {
  const providerVersions: Record<string, string> = {};
  for (const [provider, version] of Object.entries(input.providerVersions).sort(([a], [b]) =>
    compareStrings(a, b)
  )) {
    providerVersions[provider] = version;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: (input.now ?? new Date()).toISOString(),
    project: {
      id: input.project.id,
      name: input.project.name,
      organism: input.project.organism,
    },
    runs: [...input.runs].sort(byId),
    assets: [...input.assets].sort(byId),
    providerVersions,
    scoring: {
      version: input.scoring.version,
      name: input.scoring.name,
      description: input.scoring.description,
      weights: {
        expression: input.scoring.weights.expression,
        pathway: input.scoring.weights.pathway,
        network: input.scoring.weights.network,
        literature: input.scoring.weights.literature,
      },
    },
    environment: {
      app: input.appVersion ?? DEFAULT_APP,
      node: process.version,
      platform: process.platform,
    },
  };
}

/**
 * SHA-256 of the manifest's stable JSON representation. Equivalent manifests
 * with different runtime key order produce the same digest.
 */
export function manifestChecksum(manifest: ReportManifest): string {
  return createHash("sha256").update(stableJson(manifest), "utf8").digest("hex");
}
