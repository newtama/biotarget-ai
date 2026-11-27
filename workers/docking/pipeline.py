"""End-to-end docking pipeline for one receptor and a small ligand panel.

The web app only queues a job. This worker performs receptor preparation once,
docks each ligand in its own workspace, exports the best pose, annotates
distance-based contacts and (for the control) computes a symmetry-corrected
redocking RMSD. Failures are per-ligand and never invalidate the other results.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from prep import write_receptor_pdb

BASE = Path(__file__).resolve().parent
PYTHON = sys.executable


def tool(name: str) -> Path:
    base = name[:-4] if name.endswith(".exe") else name
    for candidate_name in (name, base, f"{base}.exe"):
        candidate = Path(PYTHON).with_name(candidate_name)
        if candidate.exists():
            return candidate
    found = shutil.which(base)
    if found:
        return Path(found)
    raise SystemExit(f"Required tool not found next to the interpreter: {base}")


def run(cmd: list[str], timeout: int = 1800) -> tuple[int, str]:
    started = time.time()
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as error:
        return 124, f"Timed out after {timeout}s: {error}"
    return proc.returncode, (proc.stdout or "") + "\n" + (proc.stderr or "")


def slug(value: str) -> str:
    return "".join(character if character.isalnum() or character in "-_" else "-" for character in value)[:48]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--receptor-pdb", required=True)
    parser.add_argument("--chain", default="A")
    parser.add_argument("--box-json", required=True)
    parser.add_argument("--ligands-json", required=True)
    parser.add_argument("--outdir", required=True)
    parser.add_argument("--exhaustiveness", type=int, default=8)
    parser.add_argument("--num-modes", type=int, default=9)
    parser.add_argument("--energy-range", type=float, default=4.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--cpu", type=int, default=4)
    parser.add_argument("--control-name", default=None)
    parser.add_argument("--reference-residue", default=None)
    parser.add_argument("--reference-pdb", default=None)
    parser.add_argument("--template-sdf", default=None)
    args = parser.parse_args()

    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    receptor_dir = out / "receptor"
    receptor_dir.mkdir(exist_ok=True)

    box = json.loads(Path(args.box_json).read_text(encoding="utf-8-sig"))
    ligands = json.loads(Path(args.ligands_json).read_text(encoding="utf-8-sig"))
    summary: dict = {
        "status": "succeeded",
        "engine": "AutoDock Vina",
        "engine_version": "1.2.7",
        "box": box,
        "parameters": {
            "exhaustiveness": args.exhaustiveness,
            "num_modes": args.num_modes,
            "energy_range": args.energy_range,
            "seed": args.seed,
            "cpu": args.cpu,
        },
        "receptor": {},
        "ligands": [],
    }

    receptor_pdb = receptor_dir / "receptor.pdb"
    summary["receptor"] = write_receptor_pdb(Path(args.receptor_pdb), receptor_pdb, args.chain)
    code, log = run([str(tool("mk_prepare_receptor.exe")), "--read_pdb", str(receptor_pdb), "-o", str(receptor_dir / "receptor"), "-p", "-a"], timeout=600)
    (receptor_dir / "prepare.log").write_text(log, encoding="utf-8")
    if code != 0:
        summary["status"] = "failed"
        summary["error"] = "Receptor preparation failed"
        summary["receptor"]["log"] = log[-2000:]
        (out / "pipeline-result.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        print(json.dumps(summary, indent=2))
        sys.exit(1)

    receptor_pdbqt = receptor_dir / "receptor.pdbqt"
    summary["receptor"]["pdbqt"] = str(receptor_pdbqt)
    if "Template matching failed" in log:
        summary["receptor"]["warnings"] = [
            "Some residues were ignored because no Meeko force-field template matched; see prepare.log."
        ]

    prep = {"box": box}
    (out / "prep.json").write_text(json.dumps(prep, indent=2), encoding="utf-8")

    for entry in ligands:
        name = str(entry["name"])
        sdf_path = Path(entry["sdfPath"])
        workspace = out / "ligands" / slug(name)
        workspace.mkdir(parents=True, exist_ok=True)
        ligand_pdbqt = workspace / "ligand.pdbqt"
        result: dict = {"name": name, "sdfPath": str(sdf_path), "status": "failed", "error": None}

        code, log = run([str(tool("mk_prepare_ligand.exe")), "-i", str(sdf_path), "-o", str(ligand_pdbqt)], timeout=300)
        (workspace / "ligand-prep.log").write_text(log, encoding="utf-8")
        if code != 0 or not ligand_pdbqt.exists():
            result["error"] = "Ligand preparation failed"
            summary["ligands"].append(result)
            continue

        dock_cmd = [
            PYTHON, str(BASE / "dock.py"),
            "--receptor", str(receptor_pdbqt),
            "--ligand", str(ligand_pdbqt),
            "--prep", str(out / "prep.json"),
            "--outdir", str(workspace / "docking"),
            "--exhaustiveness", str(args.exhaustiveness),
            "--num-modes", str(args.num_modes),
            "--energy-range", str(args.energy_range),
            "--seed", str(args.seed),
            "--cpu", str(args.cpu),
        ]
        code, log = run(dock_cmd, timeout=3600)
        (workspace / "dock.log").write_text(log, encoding="utf-8")
        result_file = workspace / "docking" / "result.json"
        if code != 0 or not result_file.exists():
            result["error"] = "Vina failed; see dock.log"
            summary["ligands"].append(result)
            continue

        docked = json.loads(result_file.read_text(encoding="utf-8"))
        result["modes"] = docked.get("modes", [])
        result["posePdbqt"] = docked.get("pose_file")
        result["log"] = str(workspace / "dock.log")

        pose_one = workspace / "docking" / "pose_1.pdbqt"
        pose_sdf = workspace / "pose1.sdf"
        if pose_one.exists():
            code, export_log = run([str(tool("mk_export.exe")), str(pose_one), "-s", str(pose_sdf)], timeout=300)
            (workspace / "export.log").write_text(export_log, encoding="utf-8")
            if pose_sdf.exists():
                result["poseSdf"] = str(pose_sdf)
                code, annotation_log = run(
                    [
                        PYTHON, str(BASE / "annotate.py"),
                        "--receptor-pdb", str(receptor_pdb),
                        "--chain", args.chain,
                        "--ligand-sdf", str(pose_sdf),
                        "--out", str(workspace / "interactions.json"),
                    ],
                    timeout=300,
                )
                annotations = workspace / "interactions.json"
                if annotations.exists():
                    result["interactions"] = json.loads(annotations.read_text(encoding="utf-8")).get("contacts", [])
                else:
                    result["interactions"] = []
                    result["interactionError"] = annotation_log[-1000:]

        if (
            args.control_name
            and name == args.control_name
            and args.reference_residue
            and args.reference_pdb
            and args.template_sdf
            and result.get("poseSdf")
        ):
            code, rmsd_log = run(
                [
                    PYTHON, str(BASE / "rmsd.py"),
                    "--reference-pdb", args.reference_pdb,
                    "--chain", args.chain,
                    "--residue", args.reference_residue,
                    "--template-sdf", args.template_sdf,
                    "--pose-sdf", result["poseSdf"],
                ],
                timeout=300,
            )
            (workspace / "rmsd.log").write_text(rmsd_log, encoding="utf-8")
            try:
                start = rmsd_log.find("{")
                end = rmsd_log.rfind("}")
                rmsd = json.loads(rmsd_log[start : end + 1])
                result["redockingRmsd"] = rmsd.get("rmsd_angstrom")
                result["rmsdMethod"] = rmsd.get("method")
            except (json.JSONDecodeError, ValueError):
                result["rmsdError"] = rmsd_log[-1000:]

        result["status"] = "succeeded"
        summary["ligands"].append(result)

    succeeded = [entry for entry in summary["ligands"] if entry["status"] == "succeeded"]
    failed = [entry for entry in summary["ligands"] if entry["status"] != "succeeded"]
    if not succeeded:
        summary["status"] = "failed"
    elif failed:
        summary["status"] = "partial"

    (out / "pipeline-result.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k != "ligands"}, indent=2))
    print(f"ligands: {len(succeeded)} succeeded, {len(failed)} failed")


if __name__ == "__main__":
    main()

