import type { DockingBox } from "@/lib/domain/types";

const COMMON_LIGANDS = new Set([
  "HOH",
  "WAT",
  "NAG",
  "GOL",
  "PO4",
  "NH4",
  "SO4",
  "CL",
  "NA",
  "MG",
  "ZN",
  "CA",
  "EDO",
  "PEG",
  "COH",
]);

export interface PdbLigand {
  code: string;
  chain: string;
  atomCount: number;
}

export function listPdbLigands(pdb: string): PdbLigand[] {
  const counts = new Map<string, { code: string; chain: string; atomCount: number }>();
  for (const line of pdb.split(/\r?\n/)) {
    if (!line.startsWith("HETATM")) continue;
    const code = line.slice(17, 20).trim();
    const chain = line.slice(21, 22).trim() || "A";
    if (!code || COMMON_LIGANDS.has(code)) continue;
    // The same ligand can appear in several chains of a homodimer; the selected
    // receptor chain determines the box, so report each code once.
    const current = counts.get(code);
    if (current) current.atomCount += 1;
    else counts.set(code, { code, chain, atomCount: 1 });
  }
  return [...counts.values()].sort((a, b) => b.atomCount - a.atomCount);
}

/**
 * Derives a binding box from the coordinates of a co-crystal ligand. The box is
 * padded, then clamped so it stays usable for a modest CPU docking job.
 */
export function deriveBoxFromPdb(
  pdb: string,
  chain: string,
  ligandCode: string,
  options: { padding?: number; minimum?: number; maximum?: number } = {}
): DockingBox | null {
  const padding = options.padding ?? 8;
  const minimum = options.minimum ?? 22;
  const maximum = options.maximum ?? 30;
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];

  for (const line of pdb.split(/\r?\n/)) {
    if (!line.startsWith("HETATM")) continue;
    if (line.slice(17, 20).trim() !== ligandCode) continue;
    if (line.slice(21, 22).trim() !== chain) continue;
    const x = Number(line.slice(30, 38));
    const y = Number(line.slice(38, 46));
    const z = Number(line.slice(46, 54));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    xs.push(x);
    ys.push(y);
    zs.push(z);
  }

  if (xs.length === 0) return null;
  const center = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const size = (values: number[]) =>
    Math.min(maximum, Math.max(minimum, Math.max(...values) - Math.min(...values) + 2 * padding));

  return {
    center: {
      x: round(center(xs)),
      y: round(center(ys)),
      z: round(center(zs)),
    },
    size: {
      x: round(size(xs)),
      y: round(size(ys)),
      z: round(size(zs)),
    },
    source: {
      type: "co_crystal_ligand",
      residue: ligandCode,
      chain,
      atomCount: xs.length,
    },
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
