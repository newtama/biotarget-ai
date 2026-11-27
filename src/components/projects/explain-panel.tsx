"use client";

import { useState, useTransition } from "react";
import { Bot, Info, Loader2, Sparkles } from "lucide-react";
import { EvidenceBadge } from "@/components/research/evidence";
import { Button } from "@/components/ui/button";
import { explainProjectAction } from "@/lib/actions/ai";
import type { Explanation } from "@/lib/ai/explain";

export function ExplainPanel({ projectId }: { projectId: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Explanation | null>(null);
  const [error, setError] = useState("");

  const run = () => {
    setError("");
    startTransition(async () => {
      const response = await explainProjectAction(projectId);
      if (!response.ok) {
        setError(response.error);
        return;
      }
      setResult(response.explanation);
    });
  };

  const label = (id: string) => result?.citations.find((citation) => citation.id === id)?.label ?? id;

  return (
    <section className="rounded-md border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="size-4 text-evidence-ai" aria-hidden />
            <h2 className="text-[13px] font-semibold">Research explainer</h2>
            <EvidenceBadge kind="ai" />
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Read-only. Summarises stored evidence; cannot start jobs or change settings.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={run} disabled={pending}>
          {pending ? <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden /> : <Sparkles className="mr-1.5 size-3.5" aria-hidden />}
          {result ? "Explain again" : "Explain the current evidence"}
        </Button>
      </div>

      <div className="p-4">
        {!result && !error && (
          <p className="text-[11px] leading-5 text-muted-foreground">
            Produces a short, citation-constrained interpretation of the stored ranking, pathways,
            structure and docking results. Claims without a resolvable citation are discarded before
            display.
          </p>
        )}

        {error && <p className="text-[11px] text-destructive">{error}</p>}

        {result && !result.available && (
          <div className="flex items-start gap-2 rounded-sm border bg-muted/30 p-3 text-[11px] leading-5 text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {result.reason}
          </div>
        )}

        {result?.available && (
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Summary</p>
              <ul className="mt-2 space-y-2">
                {result.summary.map((claim, index) => (
                  <li key={index} className="text-[11px] leading-5">
                    {claim.text}
                    <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                      {claim.citationIds.map((id) => (
                        <span
                          key={id}
                          className="rounded-sm border bg-muted/40 px-1 py-0.5 font-mono text-[8px] text-muted-foreground"
                          title={result.citations.find((citation) => citation.id === id)?.detail}
                        >
                          {label(id)}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {result.limitations.length > 0 && (
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Limitations</p>
                <ul className="mt-2 space-y-1.5">
                  {result.limitations.map((claim, index) => (
                    <li key={index} className="text-[11px] leading-5 text-muted-foreground">
                      {claim.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.cannotVerify.length > 0 && (
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Could not verify</p>
                <ul className="mt-1.5 space-y-1">
                  {result.cannotVerify.map((item) => (
                    <li key={item} className="text-[10px] leading-5 text-muted-foreground">— {item}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="border-t pt-2 font-mono text-[9px] text-muted-foreground">
              {result.model} · prompt {result.promptVersion}
              {result.droppedClaims > 0 ? ` · ${result.droppedClaims} uncited claim(s) discarded` : ""}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
