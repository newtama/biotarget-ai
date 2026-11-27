"""Distance-based contact annotation for a docked pose.

This is deliberately simple and explicitly labelled in the UI as a computational
annotation, not evidence of binding. It reports the closest contact per residue
using element-based rules; it does not assign bond orders or protonation states.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from rdkit import Chem

AROMATIC_RESIDUES = {"PHE", "TYR", "TRP", "HIS"}


def element_of(line: str) -> str:
    element = line[76:78].strip()
    if element:
        return element.upper()
    name = line[12:16].strip()
    return "".join(c for c in name if c.isalpha())[:1].upper() or "C"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--receptor-pdb", required=True)
    parser.add_argument("--chain", default="A")
    parser.add_argument("--ligand-sdf", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--max-contacts", type=int, default=16)
    args = parser.parse_args()

    mol = Chem.MolFromMolFile(args.ligand_sdf, removeHs=True, sanitize=True)
    if mol is None:
        raise SystemExit("Could not read ligand SDF")
    conf = mol.GetConformer()
    ligand_atoms = []
    for atom in mol.GetAtoms():
        position = conf.GetAtomPosition(atom.GetIdx())
        ligand_atoms.append(
            {
                "index": atom.GetIdx(),
                "element": atom.GetSymbol().upper(),
                "aromatic": atom.GetIsAromatic(),
                "x": position.x,
                "y": position.y,
                "z": position.z,
            }
        )

    protein_atoms = []
    for line in Path(args.receptor_pdb).read_text(encoding="utf-8", errors="replace").splitlines():
        if not line.startswith("ATOM  "):
            continue
        if line[21:22].strip() != args.chain:
            continue
        try:
            protein_atoms.append(
                {
                    "residue": f"{line[17:20].strip()}{line[22:26].strip()}",
                    "resname": line[17:20].strip(),
                    "chain": line[21:22].strip(),
                    "atom": line[12:16].strip(),
                    "element": element_of(line),
                    "x": float(line[30:38]),
                    "y": float(line[38:46]),
                    "z": float(line[46:54]),
                }
            )
        except ValueError:
            continue

    best: dict[tuple[str, str], dict] = {}
    for lig in ligand_atoms:
        if lig["element"] == "H":
            continue
        for prot in protein_atoms:
            if prot["element"] == "H":
                continue
            dx = lig["x"] - prot["x"]
            dy = lig["y"] - prot["y"]
            dz = lig["z"] - prot["z"]
            distance = (dx * dx + dy * dy + dz * dz) ** 0.5
            if distance > 4.5:
                continue

            kind = None
            if lig["element"] == "C" and prot["element"] == "C":
                kind = "hydrophobic"
            elif (
                lig["element"] in {"N", "O"}
                and prot["element"] in {"N", "O"}
                and distance <= 3.5
                and (lig["element"] == "N" or prot["element"] == "N")
            ):
                kind = "hydrogen_bond"
            elif lig["element"] in {"N", "O", "S"} and prot["element"] in {"N", "O", "S"}:
                kind = "polar_contact"
            if not kind:
                continue

            key = (prot["residue"], kind)
            if key not in best or distance < best[key]["distanceAngstrom"]:
                best[key] = {
                    "residue": prot["residue"],
                    "chain": prot["chain"],
                    "type": kind,
                    "distanceAngstrom": round(distance, 2),
                    "ligandAtom": f"{lig['element']}{lig['index'] + 1}",
                    "proteinAtom": f"{prot['atom']}",
                }

    contacts = sorted(best.values(), key=lambda item: item["distanceAngstrom"])[: args.max_contacts]
    payload = {
        "method": "distance-based contact annotation (element and residue rules, 4.5 A cutoff)",
        "interpretation": "Computational annotation only; not evidence of binding or inhibition.",
        "contacts": contacts,
    }
    Path(args.out).write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
