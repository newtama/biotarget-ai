"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runEvidenceAction } from "@/lib/actions/data";

export function RunEvidenceButton({ projectId, hasResults }: { projectId: string; hasResults: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const run = () => {
    setError("");
    startTransition(async () => {
      const result = await runEvidenceAction(projectId);
      const failures = [
        !result.network.ok ? `STRING: ${"error" in result.network ? result.network.error : "failed"}` : null,
        !result.pathway.ok ? `Reactome: ${"error" in result.pathway ? result.pathway.error : "failed"}` : null,
        !result.literature.ok ? `Europe PMC: ${"error" in result.literature ? result.literature.error : "failed"}` : null,
        !result.ranking.ok ? `Ranking: ${"error" in result.ranking ? result.ranking.error : "failed"}` : null,
      ].filter(Boolean);

      if (failures.length > 0) {
        setError(failures.join(" · "));
        toast.error("Evidence pipeline finished with errors", { description: failures[0] });
      } else {
        toast.success("Evidence pipeline complete", {
          description: "STRING network, Reactome pathways, literature counts and ranking recorded.",
        });
      }
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button onClick={run} disabled={pending} size="sm">
        {pending ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <Play className="mr-1.5 size-3.5" aria-hidden />}
        {pending ? "Running evidence…" : hasResults ? "Re-run evidence" : "Run evidence pipeline"}
      </Button>
      {pending && (
        <p className="font-mono text-[9px] text-muted-foreground">
          STRING · Reactome · Europe PMC · ranking (~20s)
        </p>
      )}
      {error && (
        <p className="flex items-start gap-1 text-[10px] text-destructive">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}
