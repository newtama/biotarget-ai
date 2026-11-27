"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Upload, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { commitImportAction, previewImportAction } from "@/lib/actions/data";
import { cn } from "@/lib/utils";

type Preview = Awaited<ReturnType<typeof previewImportAction>>;

const namespaces = [
  { value: "symbol", label: "Gene symbol" },
  { value: "entrez", label: "Entrez Gene ID" },
  { value: "ensembl", label: "Ensembl gene ID" },
  { value: "uniprot", label: "UniProt accession" },
];

export function ImportWizard({ projectId }: { projectId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [namespace, setNamespace] = useState("symbol");
  const [datasetType, setDatasetType] = useState("gene_list");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [columns, setColumns] = useState({
    identifierColumn: "",
    log2FoldChangeColumn: "",
    adjustedPValueColumn: "",
    baseMeanColumn: "",
  });
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ accepted: number; ambiguous: number; unmapped: number } | null>(null);
  const [pending, startTransition] = useTransition();

  function buildInput() {
    const data = new FormData();
    if (mode === "upload" && file) data.set("file", file);
    else data.set("text", text);
    data.set("datasetType", datasetType);
    data.set("namespace", namespace);
    data.set("filename", file?.name ?? "gene-list.txt");
    return data;
  }

  function handlePreview() {
    setError("");
    setResult(null);
    startTransition(async () => {
      const data = buildInput();
      const parsed = await previewImportAction(projectId, data);
      setPreview(parsed);
      if (!parsed.ok) {
        setError(parsed.error ?? "Could not parse the input.");
        return;
      }
      setColumns({
        identifierColumn: parsed.suggestions?.identifier ?? parsed.headers?.[0] ?? "",
        log2FoldChangeColumn: parsed.suggestions?.log2fc ?? "",
        adjustedPValueColumn: parsed.suggestions?.padj ?? "",
        baseMeanColumn: parsed.suggestions?.basemean ?? "",
      });
      if (parsed.detectedType) setDatasetType(parsed.detectedType);
    });
  }

  function handleImport() {
    if (!preview?.ok) return;
    setError("");
    startTransition(async () => {
      const data = buildInput();
      data.set("identifierColumn", columns.identifierColumn);
      if (columns.log2FoldChangeColumn) data.set("log2FoldChangeColumn", columns.log2FoldChangeColumn);
      if (columns.adjustedPValueColumn) data.set("adjustedPValueColumn", columns.adjustedPValueColumn);
      if (columns.baseMeanColumn) data.set("baseMeanColumn", columns.baseMeanColumn);
      const imported = await commitImportAction(projectId, data);
      if (!imported.ok) {
        setError(imported.error);
        return;
      }
      setResult({ accepted: imported.accepted, ambiguous: imported.ambiguous, unmapped: imported.unmapped });
      toast.success("Import complete", {
        description: `${imported.accepted} accepted, ${imported.ambiguous} ambiguous, ${imported.unmapped} unmapped.`,
      });
      setPreview(null);
      setText("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    });
  }

  if (result) {
    return (
      <div className="rounded-md border border-success/30 bg-success/5 p-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          <div className="flex-1">
            <p className="text-[13px] font-medium">Dataset imported</p>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              {result.accepted} identifiers accepted, {result.ambiguous} need review,{" "}
              {result.unmapped} unmapped. The mapping table and SHA-256 are stored with the
              project.
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setResult(null)}>
                Import another
              </Button>
              <Button size="sm" onClick={() => router.refresh()}>
                View mapping
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-md border bg-muted/40 p-0.5">
        {(["paste", "upload"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setMode(option)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-[11px] capitalize transition-colors",
              mode === option ? "bg-card font-medium shadow-xs" : "text-muted-foreground"
            )}
            aria-pressed={mode === option}
          >
            {option === "paste" ? <Wand2 className="size-3.5" aria-hidden /> : <Upload className="size-3.5" aria-hidden />}
            {option}
          </button>
        ))}
      </div>

      {mode === "paste" ? (
        <div className="space-y-1.5">
          <Label htmlFor="identifiers">Identifiers</Label>
          <Textarea
            id="identifiers"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={"PTGS2\nTNF\nIL6\nIL1B"}
            rows={8}
            className="font-mono text-[12px]"
          />
          <p className="text-[11px] text-muted-foreground">
            One per line, or a CSV/TSV table with a header row. Blank and duplicate rows
            are reported before import.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="file">CSV, TSV or plain text</Label>
          <label
            htmlFor="file"
            className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-4 py-8 text-[12px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/30"
          >
            <FileUp className="size-4" aria-hidden />
            {file ? file.name : "Choose a file (max 2 MB)"}
          </label>
          <input
            ref={fileRef}
            id="file"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            className="sr-only"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="namespace">Identifier namespace</Label>
          <select
            id="namespace"
            value={namespace}
            onChange={(event) => setNamespace(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px]"
          >
            {namespaces.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="datasetType">Dataset type</Label>
          <select
            id="datasetType"
            value={datasetType}
            onChange={(event) => setDatasetType(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px]"
          >
            <option value="gene_list">Curated gene list</option>
            <option value="deg_table">Differential-expression table</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-[11px] leading-5 text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </div>
      )}

      {!preview ? (
        <Button onClick={handlePreview} disabled={pending || (mode === "paste" ? !text.trim() : !file)}>
          {pending && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />}
          Preview and validate
        </Button>
      ) : (
        <div className="space-y-4 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-sm border bg-muted/40 px-2 py-1 font-mono text-[10px]">
              {preview.rowCount} rows
            </span>
            <span className="rounded-sm border bg-muted/40 px-2 py-1 font-mono text-[10px]">
              {preview.delimiter === "\t" ? "TSV" : `${preview.delimiter ?? ","}-separated`}
            </span>
            <span className="rounded-sm border bg-muted/40 px-2 py-1 font-mono text-[10px]">
              {preview.detectedType === "deg_table" ? "DEG table" : "Gene list"}
            </span>
            {(preview.duplicates?.length ?? 0) > 0 && (
              <span className="rounded-sm border border-warning/30 bg-warning/10 px-2 py-1 font-mono text-[10px] text-warning">
                {preview.duplicates?.length} duplicates
              </span>
            )}
            {(preview.invalidRows?.length ?? 0) > 0 && (
              <span className="rounded-sm border border-destructive/30 bg-destructive/5 px-2 py-1 font-mono text-[10px] text-destructive">
                {preview.invalidRows?.length} invalid
              </span>
            )}
          </div>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-[11px]">
              <thead className="bg-muted/50 text-left">
                <tr>
                  {preview.headers?.map((header) => (
                    <th key={header} className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {preview.sample?.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="max-w-40 truncate px-2.5 py-1.5 font-mono text-[10px]">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["identifierColumn", "Identifier column", true],
              ["log2FoldChangeColumn", "log2 fold-change (optional)", false],
              ["adjustedPValueColumn", "Adjusted p-value (optional)", false],
              ["baseMeanColumn", "Base mean (optional)", false],
            ].map(([key, label, required]) => (
              <div key={key as string} className="space-y-1">
                <Label htmlFor={key as string} className="text-[11px]">{label as string}</Label>
                <select
                  id={key as string}
                  value={columns[key as keyof typeof columns]}
                  onChange={(event) => setColumns((current) => ({ ...current, [key as string]: event.target.value }))}
                  className="h-8 w-full rounded-md border border-input bg-transparent px-2 text-[11px]"
                  required={required as boolean}
                >
                  <option value="">{required ? "Required" : "Not provided"}</option>
                  {preview.headers?.map((header) => (
                    <option key={header} value={header}>{header}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {preview.invalidRows && preview.invalidRows.length > 0 && (
            <details className="rounded-md border bg-muted/20 p-3 text-[11px]">
              <summary className="cursor-pointer font-medium">
                Row-level issues ({preview.invalidRows.length})
              </summary>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                {preview.invalidRows.slice(0, 8).map((row) => (
                  <li key={`${row.row}-${row.value}`} className="font-mono text-[10px]">
                    line {row.row}: {row.value || "(blank)"} â€” {row.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleImport} disabled={pending || !columns.identifierColumn}>
              {pending && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />}
              Import and map {preview.rowCount ?? 0} identifiers
            </Button>
            <Button variant="ghost" onClick={() => setPreview(null)} disabled={pending}>
              Back
            </Button>
            <p className="text-[10px] text-muted-foreground">
              Mapping is recorded as an immutable analysis run.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

