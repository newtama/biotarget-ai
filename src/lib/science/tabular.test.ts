import { describe, expect, it } from "vitest";
import { detectDelimiter, parseDelimited, parseGeneTable, suggestColumn } from "./tabular";

describe("detectDelimiter", () => {
  it("recognises each supported delimiter", () => {
    expect(detectDelimiter("gene\tlog2FC\tpadj\nTP53\t1\t0.1")).toBe("\t");
    expect(detectDelimiter("gene,log2FC,padj\nTP53,1,0.1")).toBe(",");
    expect(detectDelimiter("gene;log2FC;padj\nTP53;1;0.1")).toBe(";");
    expect(detectDelimiter("gene|log2FC|padj\nTP53|1|0.1")).toBe("|");
  });

  it("ignores delimiters inside quotes", () => {
    expect(detectDelimiter('"gene, symbol";score\nTP53;1')).toBe(";");
  });

  it("defaults to a comma for single-column input", () => {
    expect(detectDelimiter("TP53\nBRCA1")).toBe(",");
    expect(detectDelimiter("")).toBe(",");
  });

  it("skips BOM, comment lines and blank lines", () => {
    expect(detectDelimiter("\uFEFF# exported\r\n\r\ngene\tpadj\r\nTP53\t0.01")).toBe("\t");
  });
});

describe("parseDelimited", () => {
  it("parses quoted fields containing commas and embedded newlines", () => {
    const table = parseDelimited(
      'gene,note\n"TP53","tumour suppressor, DNA binding\nmulti-line note"'
    );

    expect(table.delimiter).toBe(",");
    expect(table.headers).toEqual(["gene", "note"]);
    expect(table.rows).toEqual([["TP53", "tumour suppressor, DNA binding\nmulti-line note"]]);
    expect(table.warnings).toEqual([]);
  });

  it("parses escaped quotes", () => {
    const table = parseDelimited('gene,note\n"TP53","a ""quoted"" value"');

    expect(table.rows).toEqual([["TP53", 'a "quoted" value']]);
  });

  it("strips a BOM, normalises CRLF, skips comments and ignores a trailing newline", () => {
    const table = parseDelimited("\uFEFF# exported\r\n\r\ngene,score\r\nTP53,1\r\n\r\nBRCA1,2\r\n");

    expect(table.headers).toEqual(["gene", "score"]);
    expect(table.rows).toEqual([
      ["TP53", "1"],
      ["BRCA1", "2"],
    ]);
    expect(table.warnings).toEqual([]);
  });

  it("trims header whitespace", () => {
    const table = parseDelimited(" gene , score \nTP53,1");

    expect(table.headers).toEqual(["gene", "score"]);
  });

  it("honours an explicit delimiter", () => {
    const table = parseDelimited("a|b\n1|2", { delimiter: "|" });

    expect(table.headers).toEqual(["a", "b"]);
    expect(table.rows).toEqual([["1", "2"]]);
  });

  it("warns about ragged rows and unterminated quotes", () => {
    const ragged = parseDelimited("a,b\n1\n2,3,4");
    expect(ragged.warnings).toHaveLength(2);
    expect(ragged.warnings[0]).toContain("Row 2");
    expect(ragged.warnings[1]).toContain("Row 3");

    const unclosed = parseDelimited('gene,note\n"TP53,unclosed');
    expect(unclosed.warnings.some((warning) => warning.includes("Unterminated"))).toBe(true);
  });

  it("returns an empty table with a warning when there is no data", () => {
    const table = parseDelimited("\n# only a comment\n");

    expect(table.headers).toEqual([]);
    expect(table.rows).toEqual([]);
    expect(table.warnings).toContain("No tabular data found.");
  });
});

describe("parseGeneTable", () => {
  it("imports a DEG table with all mapped columns", () => {
    const result = parseGeneTable(
      "gene,log2fc,padj,baseMean\nTP53,-1.5,0.01,120.5\nBRCA1,2.2,0.001,45",
      {
        identifierColumn: "gene",
        log2FoldChangeColumn: "log2fc",
        adjustedPValueColumn: "padj",
        baseMeanColumn: "baseMean",
      }
    );

    expect(result.detectedType).toBe("deg_table");
    expect(result.headers).toEqual(["gene", "log2fc", "padj", "baseMean"]);
    expect(result.rows).toEqual([
      {
        identifier: "TP53",
        row: 2,
        log2FoldChange: -1.5,
        adjustedPValue: 0.01,
        baseMean: 120.5,
      },
      {
        identifier: "BRCA1",
        row: 3,
        log2FoldChange: 2.2,
        adjustedPValue: 0.001,
        baseMean: 45,
      },
    ]);
    expect(result.duplicates).toEqual([]);
    expect(result.blankRows).toBe(0);
    expect(result.invalidRows).toEqual([]);
    expect(result.numericWarnings).toEqual([]);
  });

  it("detects a gene list when no numeric pair is available", () => {
    const result = parseGeneTable("gene,log2fc,padj\nTP53,,\nBRCA1,abc,0.01", {
      identifierColumn: "gene",
      log2FoldChangeColumn: "log2fc",
      adjustedPValueColumn: "padj",
    });

    expect(result.detectedType).toBe("gene_list");
    expect(result.rows[0]?.log2FoldChange).toBeUndefined();
    expect(result.rows[0]?.adjustedPValue).toBeUndefined();
    expect(result.numericWarnings).toHaveLength(1);
    expect(result.numericWarnings[0]).toContain("Row 3");
  });

  it("reports duplicates case-insensitively and keeps the first row", () => {
    const result = parseGeneTable("gene,padj\nTP53,0.01\ntp53,0.02\nBRCA1,0.03", {
      identifierColumn: "gene",
      adjustedPValueColumn: "padj",
    });

    expect(result.rows.map((row) => row.identifier)).toEqual(["TP53", "BRCA1"]);
    expect(result.duplicates).toEqual(["tp53"]);
    expect(result.detectedType).toBe("gene_list");
  });

  it("reports empty and over-long identifiers without stopping the import", () => {
    const overLong = "A".repeat(65);
    const result = parseGeneTable(`gene,log2fc\n,1\n${overLong},2\nTP53,3`, {
      identifierColumn: "gene",
      log2FoldChangeColumn: "log2fc",
    });

    expect(result.rows).toEqual([{ identifier: "TP53", row: 4, log2FoldChange: 3 }]);
    expect(result.invalidRows).toEqual([
      { row: 2, value: "", reason: "Identifier is empty." },
      {
        row: 3,
        value: overLong,
        reason: "Identifier is longer than 64 characters.",
      },
    ]);
  });

  it("records non-finite numbers with their row and leaves the field undefined", () => {
    const result = parseGeneTable(
      "gene,log2fc,padj\nTP53,abc,NaN\nBRCA1,Infinity,0.01\nEGFR,1,0.02",
      {
        identifierColumn: "gene",
        log2FoldChangeColumn: "log2fc",
        adjustedPValueColumn: "padj",
      }
    );

    expect(result.detectedType).toBe("deg_table");
    expect(result.numericWarnings).toHaveLength(3);
    expect(result.numericWarnings.filter((warning) => warning.startsWith("Row 2"))).toHaveLength(2);
    expect(result.numericWarnings.some((warning) => warning.includes("Row 3"))).toBe(true);
    expect(result.rows[0]?.log2FoldChange).toBeUndefined();
    expect(result.rows[0]?.adjustedPValue).toBeUndefined();
    expect(result.rows[1]?.log2FoldChange).toBeUndefined();
    expect(result.rows[1]?.adjustedPValue).toBe(0.01);
  });

  it("accepts decimal commas with tab and semicolon delimiters", () => {
    const tabbed = parseGeneTable("gene\tlog2fc\tpadj\nTP53\t-1,5\t0,01\nBRCA1\t2\t0,001", {
      identifierColumn: "gene",
      log2FoldChangeColumn: "log2fc",
      adjustedPValueColumn: "padj",
    });

    expect(tabbed.detectedType).toBe("deg_table");
    expect(tabbed.rows[0]?.log2FoldChange).toBe(-1.5);
    expect(tabbed.rows[0]?.adjustedPValue).toBe(0.01);

    const semicolon = parseGeneTable("gene;log2fc;padj\nTP53;-1,5;0,01", {
      identifierColumn: "gene",
      log2FoldChangeColumn: "log2fc",
      adjustedPValueColumn: "padj",
    });

    expect(semicolon.rows[0]?.log2FoldChange).toBe(-1.5);
    expect(semicolon.rows[0]?.adjustedPValue).toBe(0.01);
  });

  it("counts blank lines and keeps original line numbers in row reports", () => {
    const result = parseGeneTable(
      ["# exported", "gene,padj", "", "TP53,0.01", "BRCA1,0.02", ""].join("\n"),
      { identifierColumn: "gene", adjustedPValueColumn: "padj" }
    );

    expect(result.blankRows).toBe(1);
    expect(result.rows.map((row) => row.row)).toEqual([4, 5]);
  });

  it("throws a clear error when the identifier column is missing", () => {
    expect(() => parseGeneTable("symbol,log2fc\nTP53,1", { identifierColumn: "gene" })).toThrow(
      /Identifier column "gene" was not found\. Available columns: "symbol", "log2fc"\./
    );
  });

  it("throws when an explicitly mapped optional column is missing", () => {
    expect(() =>
      parseGeneTable("gene,fold\nTP53,1", {
        identifierColumn: "gene",
        log2FoldChangeColumn: "log2fc",
      })
    ).toThrow(/Column "log2fc" was not found/);
  });

  it("matches mapped columns case-insensitively", () => {
    const result = parseGeneTable("GENE,LOG2FC,PADJ\nTP53,1,0.01", {
      identifierColumn: "gene",
      log2FoldChangeColumn: "log2fc",
      adjustedPValueColumn: "padj",
    });

    expect(result.rows).toEqual([
      { identifier: "TP53", row: 2, log2FoldChange: 1, adjustedPValue: 0.01 },
    ]);
  });
});

describe("suggestColumn", () => {
  it("matches the documented aliases case-insensitively", () => {
    expect(suggestColumn(["Gene", "log2FC", "padj", "baseMean"], "identifier")).toBe("Gene");
    expect(suggestColumn(["Gene", "log2FC", "padj", "baseMean"], "log2fc")).toBe("log2FC");
    expect(suggestColumn(["Gene", "log2FC", "padj", "baseMean"], "padj")).toBe("padj");
    expect(suggestColumn(["Gene", "log2FC", "padj", "baseMean"], "basemean")).toBe("baseMean");

    expect(suggestColumn(["SYMBOL", "LOGFOLDCHANGE"], "identifier")).toBe("SYMBOL");
    expect(suggestColumn(["x", "logFC"], "log2fc")).toBe("logFC");
    expect(suggestColumn(["x", "Adj.P.Val"], "padj")).toBe("Adj.P.Val");
    expect(suggestColumn(["x", "base_mean"], "basemean")).toBe("base_mean");
    expect(suggestColumn(["x", "entrez"], "identifier")).toBe("entrez");
  });

  it("returns undefined when no alias matches", () => {
    expect(suggestColumn(["alpha", "beta"], "identifier")).toBeUndefined();
    expect(suggestColumn([], "padj")).toBeUndefined();
  });
});
