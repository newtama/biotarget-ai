"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateReportAction } from "@/lib/actions/reports";

export function GenerateReportButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const generate = () => {
    startTransition(async () => {
      const result = await generateReportAction(projectId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Report generated", { description: "Manifest and provenance are attached." });
      router.push(`/projects/${projectId}/reports/${result.reportId}`);
    });
  };

  return (
    <Button onClick={generate} disabled={pending} size="sm">
      {pending ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <FilePlus2 className="mr-1.5 size-4" aria-hidden />}
      {pending ? "Generating…" : "Generate report"}
    </Button>
  );
}
