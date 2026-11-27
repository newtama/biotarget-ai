"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addCompoundAction, searchCompoundsAction } from "@/lib/actions/compounds";
import type { CompoundRecord } from "@/lib/providers/types";

export function CompoundSearch({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [queryType, setQueryType] = useState<"name" | "cid" | "smiles" | "inchikey">("name");
  const [results, setResults] = useState<CompoundRecord[] | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [adding, setAdding] = useState<string | null>(null);

  const search = () => {
    setError("");
    setResults(null);
    startTransition(async () => {
      const result = await searchCompoundsAction(projectId, query, queryType);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setResults(result.compounds);
    });
  };

  const add = (cid: string) => {
    setAdding(cid);
    startTransition(async () => {
      const result = await addCompoundAction(projectId, cid);
      setAdding(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Compound added", { description: "Identity and source record stored." });
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          search();
        }}
      >
        <div className="flex gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="curcumin, 969516, SMILES…"
            aria-label="Search PubChem"
          />
          <Button type="submit" size="sm" disabled={pending || query.trim().length < 2}>
            {pending && !adding ? <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden /> : <Search className="mr-1.5 size-3.5" aria-hidden />}
            Search
          </Button>
        </div>
        <select
          value={queryType}
          onChange={(event) => setQueryType(event.target.value as typeof queryType)}
          className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-[11px]"
          aria-label="PubChem query type"
        >
          <option value="name">Compound name</option>
          <option value="cid">PubChem CID</option>
          <option value="smiles">SMILES</option>
          <option value="inchikey">InChIKey</option>
        </select>
      </form>

      {error && <p className="text-[11px] text-destructive">{error}</p>}

      {results && results.length === 0 && (
        <p className="rounded-md border border-dashed p-4 text-[11px] text-muted-foreground">
          No PubChem record matched.
        </p>
      )}

      {results && results.length > 0 && (
        <ul className="divide-y rounded-md border">
          {results.map((compound) => (
            <li key={compound.cid} className="flex items-start justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium">{compound.name}</p>
                <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">
                  CID {compound.cid} · {compound.formula ?? "formula n/a"} ·{" "}
                  {compound.molecularWeight ? `${compound.molecularWeight.toFixed(1)} g/mol` : "MW n/a"}
                </p>
                <p className="mt-0.5 truncate font-mono text-[8px] text-muted-foreground">
                  {compound.inchikey}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => add(compound.cid)} disabled={pending}>
                {adding === compound.cid ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <><Plus className="mr-1 size-3" aria-hidden /> Add</>}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
