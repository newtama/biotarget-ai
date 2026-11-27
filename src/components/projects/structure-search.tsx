"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchStructuresAction, selectStructureAction } from "@/lib/actions/structures";
import type { StructureSearchHit } from "@/lib/providers/types";

export function StructureSearch({
  projectId,
  defaultQuery = "",
}: {
  projectId: string;
  defaultQuery?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(defaultQuery);
  const [hits, setHits] = useState<StructureSearchHit[] | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [selecting, setSelecting] = useState<string | null>(null);

  const search = () => {
    setError("");
    setHits(null);
    startTransition(async () => {
      const result = await searchStructuresAction(projectId, query);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setHits(result.hits);
    });
  };

  const select = (pdbId: string) => {
    setSelecting(pdbId);
    startTransition(async () => {
      const result = await selectStructureAction(projectId, pdbId);
      setSelecting(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${pdbId} added`, { description: "Structure metadata and file hash stored." });
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          search();
        }}
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="PTGS2, COX-2, 5KIR, P35354"
          aria-label="Search RCSB PDB"
        />
        <Button type="submit" size="sm" disabled={pending || query.trim().length < 2}>
          {pending && !selecting ? <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden /> : <Search className="mr-1.5 size-3.5" aria-hidden />}
          Search
        </Button>
      </form>
      <p className="text-[10px] leading-5 text-muted-foreground">
        Search by PDB ID, protein name, gene symbol or UniProt accession. Results are
        experimental entries only; resolution is one property, not a ranking.
      </p>

      {error && <p className="text-[11px] text-destructive">{error}</p>}

      {hits && hits.length === 0 && (
        <p className="rounded-md border border-dashed p-4 text-[11px] text-muted-foreground">
          No experimental structures matched. Try a gene symbol or UniProt accession.
        </p>
      )}

      {hits && hits.length > 0 && (
        <ul className="divide-y rounded-md border">
          {hits.map((hit) => (
            <li key={hit.pdbId} className="flex items-start justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-semibold">{hit.pdbId}</span>
                  {hit.method && (
                    <span className="rounded-sm border bg-muted/40 px-1 py-0.5 font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
                      {hit.method}
                    </span>
                  )}
                  {hit.resolution !== undefined && (
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {hit.resolution.toFixed(2)} Å
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-muted-foreground">
                  {hit.title}
                </p>
                {hit.organism && (
                  <p className="mt-0.5 font-mono text-[9px] text-muted-foreground">{hit.organism}</p>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => select(hit.pdbId)}
                disabled={pending}
              >
                {selecting === hit.pdbId ? <Loader2 className="size-3 animate-spin" aria-hidden /> : "Select"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
