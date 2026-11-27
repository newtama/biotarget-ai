"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProjectAction, type ProjectFormState } from "@/lib/actions/projects";
import { ORGANISMS } from "@/lib/domain/types";

const initialState: ProjectFormState = {};

export function NewProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="name">Project name</Label>
        <Input
          id="name"
          name="name"
          placeholder="COX-2 natural compound exploration"
          required
          minLength={3}
          aria-invalid={Boolean(state.fieldErrors?.name)}
          aria-describedby={state.fieldErrors?.name ? "name-error" : undefined}
        />
        {state.fieldErrors?.name && (
          <p id="name-error" className="text-[11px] text-destructive">
            {state.fieldErrors.name[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="researchQuestion">Research question</Label>
        <Textarea
          id="researchQuestion"
          name="researchQuestion"
          placeholder="Can an evidence-traceable workflow prioritise COX-2 and compare natural compounds for an exploratory structure-based analysis?"
          required
          minLength={10}
          rows={4}
          aria-invalid={Boolean(state.fieldErrors?.researchQuestion)}
        />
        <p className="text-[11px] text-muted-foreground">
          Write the question you intend to answer. It becomes the first line of every
          report and keeps the analysis honest.
        </p>
        {state.fieldErrors?.researchQuestion && (
          <p className="text-[11px] text-destructive">
            {state.fieldErrors.researchQuestion[0]}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="organismTaxid">Organism</Label>
        <select
          id="organismTaxid"
          name="organismTaxid"
          defaultValue="9606"
          className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px] shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {Object.entries(ORGANISMS).map(([taxid, name]) => (
            <option key={taxid} value={taxid}>
              {name} ({taxid})
            </option>
          ))}
        </select>
        <p className="text-[11px] text-muted-foreground">
          Organism is carried into every mapping, network and enrichment request.
          Cross-species mixing is blocked by default.
        </p>
      </div>

      <label className="flex items-start gap-2.5 rounded-md border bg-muted/30 p-3 text-[11px] leading-5 text-muted-foreground">
        <input type="checkbox" required className="mt-0.5 size-3.5 accent-[var(--primary)]" />
        <span>
          I understand this is a research prototype. Computational predictions are
          exploratory and are not experimental evidence, clinical advice, or proof of
          biological activity.
        </span>
      </label>

      {state.error && <p className="text-[12px] text-destructive">{state.error}</p>}

      <div className="flex items-center justify-end gap-2 border-t pt-4">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />}
          Create project
        </Button>
      </div>
    </form>
  );
}
