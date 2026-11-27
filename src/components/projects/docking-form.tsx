"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Move3d } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createDockingJobAction } from "@/lib/actions/docking";
import type { DockingBox } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export interface StructureOption {
  id: string;
  pdbId: string | null;
  chainId: string | null;
  title: string | null;
  ligands: Array<{ code: string; box: DockingBox }>;
}

interface CompoundOption {
  id: string;
  name: string;
  formula: string | null;
  isControl: boolean;
}

export function DockingForm({
  projectId,
  structures,
  compounds,
}: {
  projectId: string;
  structures: StructureOption[];
  compounds: CompoundOption[];
}) {
  const router = useRouter();
  const [structureId, setStructureId] = useState(structures[0]?.id ?? "");
  const structure = structures.find((row) => row.id === structureId) ?? structures[0];
  const [ligandCode, setLigandCode] = useState(structure?.ligands[0]?.code ?? "");
  const [boxSource, setBoxSource] = useState<"co_crystal" | "manual">(
    structure?.ligands.length ? "co_crystal" : "manual"
  );
  const activeBox = structure?.ligands.find((ligand) => ligand.code === ligandCode)?.box;
  const [manual, setManual] = useState({
    centerX: activeBox?.center.x ?? 0,
    centerY: activeBox?.center.y ?? 0,
    centerZ: activeBox?.center.z ?? 0,
    sizeX: activeBox?.size.x ?? 22,
    sizeY: activeBox?.size.y ?? 22,
    sizeZ: activeBox?.size.z ?? 22,
  });
  const [params, setParams] = useState({
    exhaustiveness: 8,
    numModes: 9,
    energyRange: 4,
    seed: 42,
    cpu: 4,
  });
  const [selected, setSelected] = useState<string[]>(
    compounds.filter((compound) => compound.isControl).map((compound) => compound.id)
  );
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const estimated = useMemo(
    () =>
      Math.max(
        10,
        Math.round((selected.length * params.exhaustiveness * 8) / Math.max(1, params.cpu / 4))
      ),
    [selected.length, params.exhaustiveness, params.cpu]
  );

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  };

  const selectStructure = (nextId: string) => {
    setStructureId(nextId);
    const next = structures.find((row) => row.id === nextId);
    const firstLigand = next?.ligands[0];
    setLigandCode(firstLigand?.code ?? "");
    setBoxSource(firstLigand ? "co_crystal" : "manual");
    if (firstLigand) {
      setManual({
        centerX: firstLigand.box.center.x,
        centerY: firstLigand.box.center.y,
        centerZ: firstLigand.box.center.z,
        sizeX: firstLigand.box.size.x,
        sizeY: firstLigand.box.size.y,
        sizeZ: firstLigand.box.size.z,
      });
    }
  };

  const submit = () => {
    setError("");
    if (!structureId) return setError("Select a structure.");
    if (selected.length === 0) return setError("Select at least one compound.");
    startTransition(async () => {
      const data = new FormData();
      data.set("structureId", structureId);
      data.set("ligandCode", ligandCode);
      data.set("boxSource", boxSource);
      data.set("centerX", String(manual.centerX));
      data.set("centerY", String(manual.centerY));
      data.set("centerZ", String(manual.centerZ));
      data.set("sizeX", String(manual.sizeX));
      data.set("sizeY", String(manual.sizeY));
      data.set("sizeZ", String(manual.sizeZ));
      data.set("exhaustiveness", String(params.exhaustiveness));
      data.set("numModes", String(params.numModes));
      data.set("energyRange", String(params.energyRange));
      data.set("seed", String(params.seed));
      data.set("cpu", String(params.cpu));
      for (const id of selected) data.append("compoundIds", id);

      const result = await createDockingJobAction(projectId, data);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Docking job queued", {
        description: "The worker will prepare the receptor and dock each ligand.",
      });
      router.push(`/projects/${projectId}/docking/${result.jobId}`);
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="structureId">Receptor structure</Label>
        <select
          id="structureId"
          value={structureId}
          onChange={(event) => selectStructure(event.target.value)}
          className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-[12px]"
        >
          {structures.map((option) => (
            <option key={option.id} value={option.id}>
              {option.pdbId} · chain {option.chainId} · {(option.title ?? "").slice(0, 50)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label>Binding box</Label>
        <div className="flex gap-1 rounded-md border bg-muted/40 p-0.5">
          <button
            type="button"
            onClick={() => setBoxSource("co_crystal")}
            disabled={!structure?.ligands.length}
            className={cn(
              "flex-1 rounded-sm px-2 py-1.5 text-[10px] transition-colors disabled:opacity-40",
              boxSource === "co_crystal" ? "bg-card font-medium shadow-xs" : "text-muted-foreground"
            )}
          >
            From co-crystal ligand
          </button>
          <button
            type="button"
            onClick={() => setBoxSource("manual")}
            className={cn(
              "flex-1 rounded-sm px-2 py-1.5 text-[10px] transition-colors",
              boxSource === "manual" ? "bg-card font-medium shadow-xs" : "text-muted-foreground"
            )}
          >
            Manual
          </button>
        </div>

        {boxSource === "co_crystal" ? (
          <div className="space-y-2 rounded-md border bg-muted/20 p-2.5">
            <select
              value={ligandCode}
              onChange={(event) => setLigandCode(event.target.value)}
              className="h-8 w-full rounded-md border border-input bg-transparent px-2 font-mono text-[10px]"
              aria-label="Co-crystal ligand"
            >
              {structure?.ligands.map((ligand) => (
                <option key={ligand.code} value={ligand.code}>{ligand.code}</option>
              ))}
            </select>
            {activeBox ? (
              <p className="font-mono text-[9px] leading-5 text-muted-foreground">
                centre {activeBox.center.x.toFixed(1)}, {activeBox.center.y.toFixed(1)},{" "}
                {activeBox.center.z.toFixed(1)} · size {activeBox.size.x.toFixed(0)} ×{" "}
                {activeBox.size.y.toFixed(0)} × {activeBox.size.z.toFixed(0)} Å
              </p>
            ) : (
              <p className="text-[10px] text-muted-foreground">No co-crystal ligand available.</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 rounded-md border bg-muted/20 p-2.5">
            {(["centerX", "centerY", "centerZ", "sizeX", "sizeY", "sizeZ"] as const).map((key) => (
              <div key={key}>
                <label htmlFor={key} className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                  {key}
                </label>
                <Input
                  id={key}
                  type="number"
                  step="0.1"
                  value={manual[key]}
                  onChange={(event) =>
                    setManual((current) => ({ ...current, [key]: Number(event.target.value) }))
                  }
                  className="mt-0.5 h-7 font-mono text-[10px]"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Ligands</Label>
          <span className="font-mono text-[9px] text-muted-foreground">{selected.length} selected</span>
        </div>
        <div className="scrollbar-thin max-h-44 space-y-1 overflow-auto rounded-md border p-2">
          {compounds.map((compound) => (
            <label
              key={compound.id}
              className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 text-[11px] hover:bg-muted/40"
            >
              <input
                type="checkbox"
                checked={selected.includes(compound.id)}
                onChange={() => toggle(compound.id)}
                className="size-3.5 accent-[var(--primary)]"
              />
              <span className="flex-1 truncate">{compound.name}</span>
              <span className="font-mono text-[9px] text-muted-foreground">{compound.formula ?? ""}</span>
              {compound.isControl && (
                <span className="rounded-sm border border-evidence-predicted/30 bg-evidence-predicted/10 px-1 font-mono text-[8px] uppercase text-evidence-predicted">
                  control
                </span>
              )}
            </label>
          ))}
        </div>
      </div>

      <details className="rounded-md border bg-muted/20 p-3">
        <summary className="cursor-pointer text-[11px] font-medium">Advanced parameters</summary>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[
            ["exhaustiveness", "Exhaustiveness", 1, 32],
            ["numModes", "Poses", 1, 20],
            ["energyRange", "Energy range", 1, 10],
            ["seed", "Seed", 0, 2_147_483_647],
            ["cpu", "CPU threads", 1, 32],
          ].map(([key, label, min, max]) => (
            <div key={key as string}>
              <label htmlFor={key as string} className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                {label as string}
              </label>
              <Input
                id={key as string}
                type="number"
                min={min as number}
                max={max as number}
                value={params[key as keyof typeof params]}
                onChange={(event) =>
                  setParams((current) => ({ ...current, [key as string]: Number(event.target.value) }))
                }
                className="mt-0.5 h-7 font-mono text-[10px]"
              />
            </div>
          ))}
        </div>
      </details>

      <div className="flex items-center justify-between gap-3 border-t pt-4">
        <p className="font-mono text-[9px] text-muted-foreground">
          ≈ {estimated}s CPU · {selected.length} ligand{selected.length === 1 ? "" : "s"} × {params.numModes} poses
        </p>
        <Button onClick={submit} disabled={pending}>
          {pending ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <Move3d className="mr-1.5 size-4" aria-hidden />}
          Queue docking
        </Button>
      </div>

      {error && (
        <p className="flex items-start gap-1.5 text-[11px] text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}
