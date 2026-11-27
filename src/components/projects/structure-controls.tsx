"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteStructureAction, updateStructureChainAction } from "@/lib/actions/structures";

export function StructureControls({
  projectId,
  structureId,
  chainId,
  chains,
}: {
  projectId: string;
  structureId: string;
  chainId: string;
  chains: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const changeChain = (next: string) => {
    startTransition(async () => {
      const result = await updateStructureChainAction(projectId, structureId, next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Chain ${next} selected`);
      router.refresh();
    });
  };

  const remove = () => {
    if (!window.confirm("Remove this structure from the project? Docking jobs that reference it will also be removed.")) return;
    startTransition(async () => {
      const result = await deleteStructureAction(projectId, structureId);
      if (!result.ok) {
        toast.error("Could not remove the structure.");
        return;
      }
      toast.success("Structure removed");
      router.refresh();
    });
  };

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="chain" className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
        Chain
      </label>
      <select
        id="chain"
        value={chainId}
        onChange={(event) => changeChain(event.target.value)}
        disabled={pending}
        className="h-7 rounded-sm border border-input bg-transparent px-1.5 font-mono text-[10px]"
      >
        {chains.map((chain) => (
          <option key={chain} value={chain}>{chain}</option>
        ))}
      </select>
      <Button size="icon" variant="ghost" className="size-7 text-muted-foreground" onClick={remove} disabled={pending} aria-label="Remove structure">
        {pending ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
      </Button>
    </div>
  );
}
