import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getMappings } from "@/lib/queries";
import { dataAssets, projects } from "@/lib/schema";

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.ownerId, session.user.id)))
    .limit(1);
  if (!project) return new Response("Not found", { status: 404 });

  const [asset] = await db
    .select()
    .from(dataAssets)
    .where(eq(dataAssets.projectId, project.id))
    .orderBy(dataAssets.createdAt)
    .limit(1);

  const rows = asset ? await getMappings(project.id, asset.id) : [];
  const header = [
    "input_identifier",
    "namespace",
    "normalized_symbol",
    "entrez_id",
    "ensembl_id",
    "uniprot_id",
    "mapping_status",
    "source",
    "source_version",
    "log2_fold_change",
    "adjusted_p_value",
    "note",
    "reviewer_decision",
    "reviewed_at",
  ];

  const body = [
    header.join(","),
    ...rows.map((row) =>
      [
        row.inputIdentifier,
        row.namespace,
        row.normalizedSymbol,
        row.entrezId,
        row.ensemblId,
        row.uniprotId,
        row.mappingStatus,
        row.source,
        row.sourceVersion,
        row.log2FoldChange,
        row.adjustedPValue,
        row.note,
        row.reviewerDecision,
        row.reviewedAt?.toISOString(),
      ]
        .map(csvCell)
        .join(",")
    ),
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${project.slug}-mappings.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
