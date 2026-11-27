/**
 * Dependency-free parsing for pasted or uploaded gene lists and DEG tables.
 *
 * The parser is deliberately defensive: it tolerates Excel-style BOM and CRLF,
 * comment lines, blank lines, quoted fields with embedded delimiters or
 * newlines, and escaped quotes. It never evaluates formulas and never emits a
 * number that is not finite.
 */

export type Delimiter = "," | "\t" | ";" | "|";

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  delimiter: Delimiter;
  warnings: string[];
}

export interface GeneImportRow {
  identifier: string;
  row: number;
  log2FoldChange?: number;
  adjustedPValue?: number;
  baseMean?: number;
}

export interface GeneImportResult {
  rows: GeneImportRow[];
  duplicates: string[];
  blankRows: number;
  invalidRows: Array<{ row: number; value: string; reason: string }>;
  numericWarnings: string[];
  detectedType: "gene_list" | "deg_table";
  headers: string[];
}

interface RawRecord {
  cells: string[];
  /** 1-based physical line on which the record starts. */
  line: number;
}

interface Tokenised {
  records: RawRecord[];
  blankLines: number;
  warnings: string[];
}

interface InternalTable {
  table: ParsedTable;
  lines: number[];
  blankRows: number;
}

/** Tie-break order when two delimiters appear equally often. */
const DELIMITERS: readonly Delimiter[] = ["\t", ",", ";", "|"];

const DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const DECIMAL_COMMA_PATTERN = /^[+-]?\d+,\d+(?:[eE][+-]?\d+)?$/;

const COLUMN_ALIASES: Record<"identifier" | "log2fc" | "padj" | "basemean", readonly string[]> = {
  identifier: ["gene", "gene_symbol", "symbol", "genes", "entrez", "ensembl", "uniprot", "id"],
  log2fc: ["log2foldchange", "logfc", "log2fc", "log2_fc", "fold_change"],
  padj: ["padj", "adj.p.val", "adjusted_p_value", "fdr", "qvalue"],
  basemean: ["basemean", "base_mean", "mean"],
};

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

function normaliseText(text: string): string {
  return stripBom(text).replace(/\r\n?/g, "\n");
}

/** Counts a delimiter on one line, ignoring quoted regions. */
function countOutsideQuotes(line: string, delimiter: Delimiter): number {
  let inQuotes = false;
  let count = 0;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      count += 1;
    }
  }

  return count;
}

/**
 * Picks the delimiter from the first useful line. Tabs win ties, then commas,
 * semicolons and pipes; single-column input defaults to a comma.
 */
export function detectDelimiter(sample: string): Delimiter {
  const text = normaliseText(sample);
  const line = text.split("\n").find((candidate) => {
    const trimmed = candidate.trim();
    return trimmed !== "" && !trimmed.startsWith("#");
  });

  if (!line) return ",";

  let best: Delimiter = ",";
  let bestCount = 0;
  for (const delimiter of DELIMITERS) {
    const count = countOutsideQuotes(line, delimiter);
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }

  return bestCount > 0 ? best : ",";
}

/**
 * Splits normalised text into records.
 *
 * Quotes may span physical lines. Comment and blank lines are recognised only
 * outside quotes, so a quoted note containing "#" or a blank line survives.
 */
function tokenise(text: string, delimiter: Delimiter): Tokenised {
  const lines = normaliseText(text).split("\n");
  const records: RawRecord[] = [];
  const warnings: string[] = [];
  let blankLines = 0;

  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let recording = false;
  let recordLine = 1;

  const finishRecord = (): void => {
    cells.push(cell);
    records.push({ cells, line: recordLine });
    cells = [];
    cell = "";
    recording = false;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const lineNumber = index + 1;
    const isLastLine = index === lines.length - 1;

    if (!inQuotes) {
      const trimmed = line.trim();
      if (trimmed === "") {
        // A trailing newline is not a blank data row.
        if (!isLastLine) blankLines += 1;
        continue;
      }
      if (trimmed.startsWith("#")) continue;
    }

    if (!recording) {
      recording = true;
      recordLine = lineNumber;
    }

    // The previous physical line ended inside a quoted field.
    if (inQuotes) cell += "\n";

    for (let position = 0; position < line.length; position += 1) {
      const char = line[position];

      if (inQuotes) {
        if (char === '"') {
          if (line[position + 1] === '"') {
            cell += '"';
            position += 1;
          } else {
            inQuotes = false;
          }
        } else {
          cell += char;
        }
      } else if (char === '"' && cell === "") {
        inQuotes = true;
      } else if (char === delimiter) {
        cells.push(cell);
        cell = "";
      } else {
        cell += char;
      }
    }

    // Stay in the same record when the quoted field continues below.
    if (inQuotes) continue;

    finishRecord();
  }

  if (inQuotes) {
    warnings.push("Unterminated quoted field at the end of the input.");
  }
  if (recording) {
    finishRecord();
  }

  return { records, blankLines, warnings };
}

function fieldCountMessage(actual: number, expected: number): string {
  const noun = actual === 1 ? "field" : "fields";
  return `${actual} ${noun}; expected ${expected}.`;
}

/** Shared implementation that retains source line numbers for imports. */
function parseTableInternal(text: string, delimiter: Delimiter): InternalTable {
  const tokenised = tokenise(text, delimiter);
  const warnings = [...tokenised.warnings];

  const headerRecord = tokenised.records[0];
  if (!headerRecord) {
    warnings.push("No tabular data found.");
    return {
      table: { headers: [], rows: [], delimiter, warnings },
      lines: [],
      blankRows: tokenised.blankLines,
    };
  }

  const headers = headerRecord.cells.map((header) => header.trim());
  const dataRecords = tokenised.records.slice(1);

  for (const record of dataRecords) {
    if (record.cells.length !== headers.length) {
      warnings.push(
        `Row ${record.line} has ${fieldCountMessage(record.cells.length, headers.length)}`
      );
    }
  }

  return {
    table: {
      headers,
      rows: dataRecords.map((record) => record.cells),
      delimiter,
      warnings,
    },
    lines: dataRecords.map((record) => record.line),
    blankRows: tokenised.blankLines,
  };
}

/** Parses delimited text into trimmed headers and raw data rows. */
export function parseDelimited(text: string, opts?: { delimiter?: Delimiter }): ParsedTable {
  const delimiter = opts?.delimiter ?? detectDelimiter(text);
  return parseTableInternal(text, delimiter).table;
}

/** Finds a mapped column by case-insensitive, trimmed header match. */
function findColumnIndex(headers: string[], requested: string): number | undefined {
  const wanted = requested.trim().toLowerCase();
  const index = headers.findIndex((header) => header.trim().toLowerCase() === wanted);
  return index >= 0 ? index : undefined;
}

function describeHeaders(headers: string[]): string {
  if (headers.length === 0) return "(none)";
  return headers.map((header) => `"${header}"`).join(", ");
}

function requireColumn(headers: string[], requested: string, role: string): number {
  const index = findColumnIndex(headers, requested);
  if (index === undefined) {
    throw new Error(
      `${role} column "${requested}" was not found. Available columns: ${describeHeaders(headers)}.`
    );
  }
  return index;
}

function optionalColumn(headers: string[], requested: string | undefined): number | undefined {
  if (requested === undefined) return undefined;
  const index = findColumnIndex(headers, requested);
  if (index === undefined) {
    throw new Error(
      `Column "${requested}" was not found. Available columns: ${describeHeaders(headers)}.`
    );
  }
  return index;
}

/**
 * Converts a cell to a finite number.
 *
 * A decimal comma is accepted only when the delimiter is a tab or semicolon;
 * with those delimiters a comma cannot be structural. NaN, Infinity, hex and
 * other numeric-looking strings are rejected.
 */
function parseNumericCell(raw: string, delimiter: Delimiter): number | undefined {
  let candidate = raw.trim();
  if (candidate === "") return undefined;

  if (
    (delimiter === "\t" || delimiter === ";") &&
    !candidate.includes(".") &&
    DECIMAL_COMMA_PATTERN.test(candidate)
  ) {
    candidate = candidate.replace(",", ".");
  }

  if (!DECIMAL_PATTERN.test(candidate)) return undefined;
  const value = Number(candidate);
  return Number.isFinite(value) ? value : undefined;
}

function readNumber(
  cells: string[],
  index: number | undefined,
  label: string,
  row: number,
  delimiter: Delimiter,
  warnings: string[]
): number | undefined {
  if (index === undefined) return undefined;
  const raw = cells[index] ?? "";
  if (raw.trim() === "") return undefined;

  const value = parseNumericCell(raw, delimiter);
  if (value === undefined) {
    warnings.push(`Row ${row}: "${raw.trim()}" is not a finite number in column "${label}".`);
    return undefined;
  }
  return value;
}

/**
 * Imports a gene list or DEG table using an explicit column mapping.
 *
 * The first row is always treated as the header. Rows with an unusable
 * identifier are reported in `invalidRows`; non-finite numeric cells are
 * reported in `numericWarnings` and left undefined. The first occurrence of a
 * case-insensitive duplicate identifier wins and later rows are skipped.
 */
export function parseGeneTable(
  text: string,
  mapping: {
    identifierColumn: string;
    log2FoldChangeColumn?: string;
    adjustedPValueColumn?: string;
    baseMeanColumn?: string;
    delimiter?: Delimiter;
  }
): GeneImportResult {
  const delimiter = mapping.delimiter ?? detectDelimiter(text);

  const parsed = parseTableInternal(text, delimiter);
  const { headers, rows } = parsed.table;

  const identifierIndex = requireColumn(headers, mapping.identifierColumn, "Identifier");
  const log2Index = optionalColumn(headers, mapping.log2FoldChangeColumn);
  const padjIndex = optionalColumn(headers, mapping.adjustedPValueColumn);
  const baseMeanIndex = optionalColumn(headers, mapping.baseMeanColumn);

  const resultRows: GeneImportRow[] = [];
  const duplicates: string[] = [];
  const invalidRows: GeneImportResult["invalidRows"] = [];
  const numericWarnings: string[] = [];
  const seen = new Set<string>();
  const reportedDuplicates = new Set<string>();
  let numericPairs = 0;

  for (let index = 0; index < rows.length; index += 1) {
    const cells = rows[index] ?? [];
    const rowNumber = parsed.lines[index] ?? index + 2;
    const identifier = (cells[identifierIndex] ?? "").trim();

    if (identifier === "") {
      invalidRows.push({ row: rowNumber, value: "", reason: "Identifier is empty." });
      continue;
    }
    if (identifier.length > 64) {
      invalidRows.push({
        row: rowNumber,
        value: identifier,
        reason: "Identifier is longer than 64 characters.",
      });
      continue;
    }

    const key = identifier.toLowerCase();
    if (seen.has(key)) {
      if (!reportedDuplicates.has(key)) {
        duplicates.push(identifier);
        reportedDuplicates.add(key);
      }
      continue;
    }
    seen.add(key);

    const log2FoldChange = readNumber(
      cells,
      log2Index,
      log2Index === undefined ? "" : (headers[log2Index] ?? ""),
      rowNumber,
      delimiter,
      numericWarnings
    );
    const adjustedPValue = readNumber(
      cells,
      padjIndex,
      padjIndex === undefined ? "" : (headers[padjIndex] ?? ""),
      rowNumber,
      delimiter,
      numericWarnings
    );
    const baseMean = readNumber(
      cells,
      baseMeanIndex,
      baseMeanIndex === undefined ? "" : (headers[baseMeanIndex] ?? ""),
      rowNumber,
      delimiter,
      numericWarnings
    );

    if (log2FoldChange !== undefined && adjustedPValue !== undefined) {
      numericPairs += 1;
    }

    const imported: GeneImportRow = { identifier, row: rowNumber };
    if (log2FoldChange !== undefined) imported.log2FoldChange = log2FoldChange;
    if (adjustedPValue !== undefined) imported.adjustedPValue = adjustedPValue;
    if (baseMean !== undefined) imported.baseMean = baseMean;
    resultRows.push(imported);
  }

  const detectedType =
    log2Index !== undefined && padjIndex !== undefined && numericPairs > 0
      ? "deg_table"
      : "gene_list";

  return {
    rows: resultRows,
    duplicates,
    blankRows: parsed.blankRows,
    invalidRows,
    numericWarnings,
    detectedType,
    headers,
  };
}

/**
 * Suggests the best matching header for a field using case-insensitive
 * aliases. Returns the original header string, or undefined when no alias
 * matches.
 */
export function suggestColumn(
  headers: string[],
  kind: "identifier" | "log2fc" | "padj" | "basemean"
): string | undefined {
  const aliases = COLUMN_ALIASES[kind];

  for (const header of headers) {
    if (aliases.includes(header.trim().toLowerCase())) return header;
  }

  return undefined;
}
