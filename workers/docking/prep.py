"""Receptor/ligand preparation and binding-box derivation for BioTarget AI.

This module is intentionally dependency-light and deterministic: it strips a
receptor PDB to the selected protein chain, removes waters/heteroatoms, writes a
clean PDB, and delegates PDBQT preparation to Meeko. Ligand preparation uses
Meeko's RDKit-based writer.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
from pathlib import Path

HETATM_PREFIXES = ("HETATM",)
WATER_NAMES = {"HOH", "WAT", "DOD"}


def parse_pdb(path: Path) -> list[str]:
    return path.read_text(encoding="utf-8", errors="replace").splitlines()


def chain_residues(lines: list[str], chain: str, residue: str | None = None) -> list[tuple[float, float, float]]:
    coords: list[tuple[float, float, float]] = []
    for line in lines:
        if not line.startswith(("ATOM  ", "HETATM")):
            continue
        if line[21:22].strip() != chain:
            continue
        if residue and line[17:20].strip() != residue:
            continue
        try:
            coords.append((float(line[30:38]), float(line[38:46]), float(line[46:54])))
        except ValueError:
            continue
    return coords


def write_receptor_pdb(src: Path, dst: Path, chain: str) -> dict:
    lines = parse_pdb(src)
    kept: list[str] = []
    removed_het = 0
    for line in lines:
        record = line[:6].strip()
        if record == "ATOM":
            if line[21:22].strip() != chain:
                continue
            kept.append(line)
        elif record == "HETATM":
            removed_het += 1
        elif record in {"TER", "END"}:
            continue
    kept.append("END")
    dst.write_text("\n".join(kept) + "\n", encoding="utf-8")
    return {"chain": chain, "atoms": sum(1 for l in kept if l.startswith("ATOM")), "removed_hetatm": removed_het}


def box_from_ligand(src: Path, chain: str, residue: str, padding: float = 8.0, minimum: float = 22.0, maximum: float = 30.0) -> dict:
    lines = parse_pdb(src)
    coords = chain_residues(lines, chain, residue)
    if not coords:
        raise SystemExit(f"No atoms found for ligand {residue} in chain {chain}")
    xs, ys, zs = zip(*coords)
    center = [round((min(v) + max(v)) / 2, 3) for v in (xs, ys, zs)]
    size = [round(min(maximum, max(minimum, (max(v) - min(v)) + 2 * padding)), 3) for v in (xs, ys, zs)]
    return {
        "center": dict(zip(("x", "y", "z"), center)),
        "size": dict(zip(("x", "y", "z"), size)),
        "source": {"type": "co_crystal_ligand", "residue": residue, "chain": chain, "atom_count": len(coords)},
    }


def run(cmd: list[str]) -> str:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        sys.stderr.write(proc.stdout + "\n" + proc.stderr)
        raise SystemExit(f"Command failed: {' '.join(cmd)}")
    return proc.stdout + "\n" + proc.stderr


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdb", required=True)
    parser.add_argument("--chain", default="A")
    parser.add_argument("--ligand-residue", default=None)
    parser.add_argument("--ligand-sdf", default=None)
    parser.add_argument("--outdir", required=True)
    args = parser.parse_args()

    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    src = Path(args.pdb)

    summary: dict = {"pdb": src.name, "chain": args.chain}
    receptor_pdb = out / "receptor.pdb"
    summary["receptor"] = write_receptor_pdb(src, receptor_pdb, args.chain)

    meeko = Path(sys.executable).with_name("mk_prepare_receptor.exe")
    if not meeko.exists():
        meeko = Path(sys.executable).with_name("mk_prepare_receptor")
    prep_log = run([str(meeko), "--read_pdb", str(receptor_pdb), "-o", str(out / "receptor"), "-p", "-a"])
    summary["receptor_pdbqt"] = str(out / "receptor.pdbqt")
    warnings = re.findall(r"Template matching failed for: \[(.*?)\]", prep_log)
    if warnings:
        summary["preparation_warnings"] = [
            f"Residues ignored because no force-field template matched (Meeko allow_bad_res): {warnings[-1]}"
        ]

    if args.ligand_residue:
        summary["box"] = box_from_ligand(src, args.chain, args.ligand_residue)

    if args.ligand_sdf:
        lig = Path(args.ligand_sdf)
        meeko_lig = Path(sys.executable).with_name("mk_prepare_ligand.exe")
        if not meeko_lig.exists():
            meeko_lig = Path(sys.executable).with_name("mk_prepare_ligand")
        run([str(meeko_lig), "-i", str(lig), "-o", str(out / (lig.stem + ".pdbqt"))])
        summary["ligand_pdbqt"] = str(out / (lig.stem + ".pdbqt"))

    (out / "prep.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
