"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteCompoundAction, updateCompoundRoleAction } from "@/lib/actions/compounds";

export function CompoundRole({
  projectId,
  compoundId,
  isControl,
  controlType,
}: {
  projectId: string;
  compoundId: string;
  isControl: boolean;
  controlType: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const role = !isControl ? "exploratory" : controlType?.includes("reference") ? "reference" : "control";

  const change = (next: string) => {
    startTransition(async () => {
      const result = await updateCompoundRoleAction(
        projectId,
        compoundId,
        next as "exploratory" | "reference" | "control"
      );
      if (!result.ok) {
        toast.error("Could not update the role.");
        return;
      }
      toast.success("Compound role updated");
      router.refresh();
    });
  };

  const remove = () => {
    if (!window.confirm("Remove this compound from the project?")) return;
    startTransition(async () => {
      await deleteCompoundAction(projectId, compoundId);
      toast.success("Compound removed");
      router.refresh();
    });
  };

  return (
    <div className="flex items-center justify-end gap-1">
      <select
        value={role}
        onChange={(event) => change(event.target.value)}
        disabled={pending}
        className="h-7 rounded-sm border border-input bg-transparent px-1.5 text-[10px]"
        aria-label="Compound role"
      >
        <option value="exploratory">Exploratory</option>
        <option value="reference">Reference</option>
        <option value="control">Control</option>
      </select>
      <Button size="icon" variant="ghost" className="size-7 text-muted-foreground" onClick={remove} disabled={pending} aria-label="Remove compound">
        {pending ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
      </Button>
    </div>
  );
}
