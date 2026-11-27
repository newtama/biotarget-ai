import { describe, expect, it } from "vitest";
import { deriveBoxFromPdb, listPdbLigands } from "./pdb";

function hetatm(serial: number, code: string, chain: string, x: number, y: number, z: number): string {
  const padded = String(serial).padStart(5, " ");
  const atom = " C  ";
  return `HETATM${padded} ${atom} ${code.padEnd(3, " ")} ${chain}   1    ${x
    .toFixed(3)
    .padStart(8, " ")}${y.toFixed(3).padStart(8, " ")}${z.toFixed(3).padStart(8, " ")}  1.00  0.00           ${code.slice(0, 1).padStart(2, " ")}`;
}

const pdb = [
  hetatm(1, "RCX", "A", 10, 10, 10),
  hetatm(2, "RCX", "A", 20, 14, 16),
  hetatm(3, "RCX", "B", 10, 10, 10),
  hetatm(4, "NAG", "A", 30, 30, 30),
  hetatm(5, "GOL", "A", 40, 40, 40),
].join("\n");

describe("structure geometry", () => {
  it("lists each non-common ligand once across chains", () => {
    const ligands = listPdbLigands(pdb);
    expect(ligands).toHaveLength(1);
    expect(ligands[0]).toMatchObject({ code: "RCX", chain: "A", atomCount: 3 });
  });

  it("derives a padded, clamped box from ligand coordinates", () => {
    const box = deriveBoxFromPdb(pdb, "A", "RCX", { padding: 8, minimum: 22, maximum: 30 });
    expect(box).not.toBeNull();
    expect(box?.center).toEqual({ x: 15, y: 12, z: 13 });
    expect(box?.size).toEqual({ x: 26, y: 22, z: 22 });
    expect(box?.source).toMatchObject({ type: "co_crystal_ligand", residue: "RCX", chain: "A" });
  });

  it("returns null when the ligand is absent", () => {
    expect(deriveBoxFromPdb(pdb, "A", "XXX")).toBeNull();
  });
});
