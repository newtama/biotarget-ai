import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  Loader2,
  XCircle,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { EvidenceKind } from "@/lib/domain/types";
import type { RunStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

const evidenceStyles: Record<EvidenceKind, string> = {
  observed: "bg-evidence-observed text-evidence-observed border-evidence-observed/25",
  computed: "bg-evidence-computed text-evidence-computed border-evidence-computed/25",
  predicted: "bg-evidence-predicted text-evidence-predicted border-evidence-predicted/30",
  ai: "bg-evidence-ai text-evidence-ai border-evidence-ai/25",
};

const evidenceLabels: Record<EvidenceKind, string> = {
  observed: "Observed",
  computed: "Computed",
  predicted: "Predicted",
  ai: "AI-generated",
};

export function EvidenceBadge({
  kind,
  className,
}: {
  kind: EvidenceKind;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]",
        evidenceStyles[kind],
        className
      )}
      title={`${evidenceLabels[kind]} evidence`}
    >
      {kind}
    </span>
  );
}

export function SourceRef({
  label,
  provider,
  version,
  retrievedAt,
  sourceUrl,
  detail,
}: {
  label: string;
  provider: string;
  version?: string | undefined;
  retrievedAt?: string | undefined;
  sourceUrl?: string | undefined;
  detail?: string | undefined;
}) {
  const body = (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground">
      {label}
      <ExternalLink className="size-2.5" aria-hidden />
    </span>
  );

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          {sourceUrl ? (
            <a href={sourceUrl} target="_blank" rel="noreferrer" aria-label={`${label} source`}>
              {body}
            </a>
          ) : (
            <button type="button" aria-label={`${label} source`}>{body}</button>
          )}
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-72 space-y-1 p-2.5 text-[11px]">
          <p className="font-medium text-foreground">{provider}</p>
          {version && <p className="font-mono text-[10px]">Release {version}</p>}
          {retrievedAt && (
            <p className="font-mono text-[10px] text-muted-foreground">
              Retrieved {retrievedAt}
            </p>
          )}
          {detail && <p className="text-muted-foreground">{detail}</p>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const statusStyles: Record<
  RunStatus,
  { label: string; className: string; Icon: typeof CheckCircle2 }
> = {
  queued: { label: "Queued", className: "text-muted-foreground", Icon: Clock },
  running: { label: "Running", className: "text-primary", Icon: Loader2 },
  succeeded: { label: "Succeeded", className: "text-success", Icon: CheckCircle2 },
  failed: { label: "Failed", className: "text-destructive", Icon: XCircle },
  partial: { label: "Partial", className: "text-warning", Icon: AlertTriangle },
  cancelled: { label: "Cancelled", className: "text-muted-foreground", Icon: Ban },
};

export function StatusChip({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  const style = statusStyles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.1em]",
        style.className,
        className
      )}
    >
      <style.Icon
        className={cn("size-3", status === "running" && "animate-spin")}
        aria-hidden
      />
      {style.label}
    </span>
  );
}

export function ResearchDisclaimer({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-md border border-warning/30 bg-warning/5 px-3 py-2.5 text-[12px] leading-5 text-muted-foreground",
        className
      )}
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <p>
        {children ?? (
          <>
            Computational prediction — not experimental evidence. Docking scores
            are scoring-function outputs, not binding affinities or proof of
            inhibition.
          </>
        )}
      </p>
    </div>
  );
}

export function InlineLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
    >
      {children}
      <ExternalLink className="size-3" aria-hidden />
    </Link>
  );
}
