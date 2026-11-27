"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { archiveProjectAction, deleteProjectAction, updateProjectAction } from "@/lib/actions/projects";
import { ORGANISMS } from "@/lib/domain/types";

export function ProjectSettingsForm({
  projectId,
  name,
  researchQuestion,
  organismTaxid,
  status,
}: {
  projectId: string;
  name: string;
  researchQuestion: string;
  organismTaxid: number;
  status: "active" | "archived";
}) {
  const router = useRouter();
  const [values, setValues] = useState({ name, researchQuestion, organismTaxid: String(organismTaxid) });
  const [pending, startTransition] = useTransition();
  const [confirmName, setConfirmName] = useState("");

  const save = () => {
    startTransition(async () => {
      const data = new FormData();
      data.set("name", values.name);
      data.set("researchQuestion", values.researchQuestion);
      data.set("organismTaxid", values.organismTaxid);
      const result = await updateProjectAction(projectId, data);
      if (!result.ok) {
        toast.error(result.error ?? "Could not save the project.");
        return;
      }
      toast.success("Project updated");
      router.refresh();
    });
  };

  const toggleArchive = () => {
    startTransition(async () => {
      await archiveProjectAction(projectId);
      toast.success(status === "archived" ? "Project restored" : "Project archived");
      router.refresh();
    });
  };

  const remove = () => {
    if (confirmName !== name) return;
    startTransition(async () => {
      await deleteProjectAction(projectId);
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-md border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="name">Project name</Label>
          <Input id="name" value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="question">Research question</Label>
          <Textarea id="question" rows={4} value={values.researchQuestion} onChange={(event) => setValues((current) => ({ ...current, researchQuestion: event.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="organism">Organism</Label>
          <select
            id="organism"
            value={values.organismTaxid}
            onChange={(event) => setValues((current) => ({ ...current, organismTaxid: event.target.value }))}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-[12px]"
          >
            {Object.entries(ORGANISMS).map(([taxid, organism]) => (
              <option key={taxid} value={taxid}>{organism} ({taxid})</option>
            ))}
          </select>
          <p className="text-[10px] text-muted-foreground">
            Changing the organism does not rewrite existing runs; re-map and re-run to apply it.
          </p>
        </div>
        <div className="flex justify-end border-t pt-4">
          <Button onClick={save} disabled={pending || !values.name.trim() || values.researchQuestion.trim().length < 10}>
            {pending ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <Save className="mr-1.5 size-4" aria-hidden />}
            Save changes
          </Button>
        </div>
      </div>

      <div className="rounded-md border bg-card p-5">
        <h2 className="text-[13px] font-semibold">Archive</h2>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          Archiving keeps every record and removes the project from the active workflow. You can
          restore it at any time.
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={toggleArchive} disabled={pending}>
          <Archive className="mr-1.5 size-3.5" aria-hidden /> {status === "archived" ? "Restore project" : "Archive project"}
        </Button>
      </div>

      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-5">
        <h2 className="text-[13px] font-semibold text-destructive">Delete project</h2>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
          This removes all assets, mappings, runs, structures, compounds, docking jobs and reports.
          It cannot be undone. Type <span className="font-mono text-foreground">{name}</span> to confirm.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input value={confirmName} onChange={(event) => setConfirmName(event.target.value)} placeholder={name} className="h-8 text-[11px]" />
          <Button variant="destructive" size="sm" disabled={confirmName !== name || pending} onClick={remove}>
            <Trash2 className="mr-1.5 size-3.5" aria-hidden /> Delete project
          </Button>
        </div>
      </div>
    </div>
  );
}
