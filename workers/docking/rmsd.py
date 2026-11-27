"""Symmetry-corrected redocking RMSD against a co-crystal ligand.

The reference ligand is extracted from the PDB, bond orders are assigned from a
template SDF, and RDKit's GetBestRMS is used. Reported in Angstrom; a common
initial benchmark is 2 A, but the value is only meaningful with the preparation
and box recorded in the run.
"""

from __future__ import annotations

import argparse
import json
import tempfile
from pathlib import Path

from rdkit import Chem
from rdkit.Chem import AllChem


def extract_ligand(pdb: Path, chain: str, residue: str, out: Path) -> int:
    lines = []
    for line in pdb.read_text(encoding="utf-8", errors="replace").splitlines():
        if line.startswith("HETATM") and line[21:22].strip() == chain and line[17:20].strip() == residue:
            lines.append(line)
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-pdb", required=True)
    parser.add_argument("--chain", default="A")
    parser.add_argument("--residue", required=True)
    parser.add_argument("--template-sdf", required=True)
    parser.add_argument("--pose-sdf", required=True)
    args = parser.parse_args()

    template = Chem.MolFromMolFile(args.template_sdf, removeHs=True)
    pose = Chem.MolFromMolFile(args.pose_sdf, removeHs=True)
    if template is None or pose is None:
        raise SystemExit("Could not read template or pose SDF")

    with tempfile.TemporaryDirectory() as directory:
        ligand_pdb = Path(directory) / "reference.pdb"
        count = extract_ligand(Path(args.reference_pdb), args.chain, args.residue, ligand_pdb)
        if count == 0:
            raise SystemExit("Reference ligand not found")
        reference = Chem.MolFromPDBFile(str(ligand_pdb), removeHs=True, sanitize=False)
        if reference is None:
            raise SystemExit("Could not parse reference ligand")
        reference = AllChem.AssignBondOrdersFromTemplate(template, reference)

    value = AllChem.GetBestRMS(pose, reference)
    print(json.dumps({
        "rmsd_angstrom": round(float(value), 3),
        "method": "RDKit GetBestRMS, symmetry-corrected, hydrogens removed",
        "reference": f"{args.chain}:{args.residue}",
    }, indent=2))


if __name__ == "__main__":
    main()
