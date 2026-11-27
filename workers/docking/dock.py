"""AutoDock Vina runner for BioTarget AI.

Outputs a machine-readable result document alongside the raw Vina log and pose
file. Scores are scoring-function values (kcal/mol), never binding affinities.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

SCORE_ROW = re.compile(r"^\s*(\d+)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*$")


def split_models(text: str) -> list[str]:
    models = re.findall(r"MODEL\s+\d+\n(.*?)ENDMDL", text, flags=re.S)
    return models


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--receptor", required=True)
    parser.add_argument("--ligand", required=True)
    parser.add_argument("--prep", required=True, help="prep.json containing box")
    parser.add_argument("--outdir", required=True)
    parser.add_argument("--exhaustiveness", type=int, default=8)
    parser.add_argument("--num-modes", type=int, default=9)
    parser.add_argument("--energy-range", type=float, default=4.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--cpu", type=int, default=4)
    args = parser.parse_args()

    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    prep = json.loads(Path(args.prep).read_text(encoding="utf-8"))
    box = prep["box"]
    c, s = box["center"], box["size"]

    vina_candidates = [Path(__file__).parent / "bin" / "vina.exe", Path(__file__).parent / "bin" / "vina"]
    vina = next((candidate for candidate in vina_candidates if candidate.exists()), None)
    if vina is None:
        resolved = shutil.which("vina")
        vina = Path(resolved) if resolved else Path("vina")

    pose_file = out / "poses.pdbqt"
    cmd = [
        str(vina),
        "--receptor", str(Path(args.receptor).resolve()),
        "--ligand", str(Path(args.ligand).resolve()),
        "--center_x", str(c["x"]), "--center_y", str(c["y"]), "--center_z", str(c["z"]),
        "--size_x", str(s["x"]), "--size_y", str(s["y"]), "--size_z", str(s["z"]),
        "--exhaustiveness", str(args.exhaustiveness),
        "--num_modes", str(args.num_modes),
        "--energy_range", str(args.energy_range),
        "--seed", str(args.seed),
        "--cpu", str(args.cpu),
        "--out", str(pose_file.resolve()),
    ]
    started = datetime.now(timezone.utc)
    proc = subprocess.run(cmd, capture_output=True, text=True)
    finished = datetime.now(timezone.utc)
    (out / "vina.log").write_text(proc.stdout + "\n" + proc.stderr, encoding="utf-8")
    if proc.returncode != 0:
        print(json.dumps({"status": "failed", "error": proc.stderr[-2000:] or proc.stdout[-2000:]}))
        sys.exit(1)

    modes = []
    in_table = False
    for line in proc.stdout.splitlines():
        if "-----+" in line:
            in_table = True
            continue
        if not in_table:
            continue
        if not line.strip():
            break
        m = SCORE_ROW.match(line)
        if m and int(m.group(1)) == len(modes) + 1:
            modes.append({
                "mode": int(m.group(1)),
                "affinity_kcal_mol": float(m.group(2)),
                "rmsd_lower_bound": float(m.group(3)),
                "rmsd_upper_bound": float(m.group(4)),
            })

    pose_text = pose_file.read_text(encoding="utf-8") if pose_file.exists() else ""
    model_texts = split_models(pose_text)
    for entry in modes:
        idx = entry["mode"] - 1
        if 0 <= idx < len(model_texts):
            fragment = f"MODEL {entry['mode']}\n{model_texts[idx]}ENDMDL\n"
            (out / f"pose_{entry['mode']}.pdbqt").write_text(fragment, encoding="utf-8")

    result = {
        "status": "succeeded",
        "engine": "AutoDock Vina",
        "engine_version": "1.2.7",
        "started_at": started.isoformat(),
        "finished_at": finished.isoformat(),
        "duration_seconds": round((finished - started).total_seconds(), 2),
        "box": box,
        "parameters": {
            "exhaustiveness": args.exhaustiveness,
            "num_modes": args.num_modes,
            "energy_range": args.energy_range,
            "seed": args.seed,
            "cpu": args.cpu,
        },
        "modes": modes,
        "pose_file": str(pose_file),
        "log_file": str(out / "vina.log"),
        "interpretation": "Vina scores are scoring-function outputs, not experimental binding affinities.",
    }
    (out / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
