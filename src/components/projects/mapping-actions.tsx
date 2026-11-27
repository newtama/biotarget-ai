"use client";

import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateMappingDecisionAction } from "@/lib/actions/data";

export function MappingActions({
  projectId,
  mappingId,
  status,
}: {
  projectId: string;
  mappingId: string;
  status: "accepted" | "ambiguous" | "unmapped" | "excluded";
}) {
  const [pending, startTransition] = useTransition();

  const update = (decision: "accepted" | "excluded") => {
    startTransition(async () => {
      const result = await updateMappingDecisionAction(projectId, mappingId, decision);
      if (!result.ok) {
        toast.error(result.error ?? "Could not update the mapping.");
        return;
      }
      toast.success(decision === "accepted" ? "Mapping accepted" : "Mapping excluded");
    });
  };

  if (status === "excluded") {
    return (
      <Button size="sm" variant="ghost" onClick={() => update("accepted")} disabled={pending}>
        {pending ? <Loader2 className="size-3 animate-spin" aria-hidden /> : "Restore"}
      </Button>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      {status !== "accepted" && (
        <Button size="sm" variant="ghost" onClick={() => update("accepted")} disabled={pending}>
          {pending ? <Loader2 className="size-3 animate-spin" aria-hidden /> : "Accept"}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => update("excluded")} disabled={pending}>
        Exclude
      </Button>
    </div>
  );
}
