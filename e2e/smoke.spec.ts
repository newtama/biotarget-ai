import { readFileSync } from "fs";
import { join } from "path";
import { test, expect } from "@playwright/test";

function readContext() {
  return JSON.parse(
    readFileSync(join(process.cwd(), "e2e", ".auth", "context.json"), "utf8")
  ) as { projectId: string; projectName: string };
}

const PANEL = [
  "PTGS2", "PTGS1", "PLA2G4A", "PTGES", "HPGD", "TNF", "IL6", "IL1B",
  "CXCL8", "CCL2", "NFKB1", "RELA", "STAT3", "JUN", "FOS", "MAPK1",
  "MAPK3", "MAPK14", "AKT1", "PIK3CA", "SRC", "EGFR", "NOS2", "VEGFA",
].join("\n");

test("import → evidence → structure → compounds → docking → report", async ({ page }) => {
  test.setTimeout(8 * 60 * 1000);
  const consoleErrors: string[] = [];
  const badResponses: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      badResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  const projectId = readContext().projectId;

  // 1. Import and map
  await page.goto(`/projects/${projectId}/data`);
  await expect(page.getByText("Import dataset")).toBeVisible();
  await page.getByLabel("Identifiers").fill(PANEL);
  await page.getByRole("button", { name: "Preview and validate" }).click();
  const importButton = page.getByRole("button", { name: /Import and map 24 identifiers/ });
  await expect(importButton).toBeVisible({ timeout: 30_000 });
  await importButton.click();
  await expect(page.getByText("Dataset imported")).toBeVisible({ timeout: 120_000 });
  await page.reload();
  await expect(page.getByText("Mapping review")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(24);

  // 2. Evidence pipeline. Europe PMC can be slow or unavailable; the app degrades
  // to a partial ranking rather than hanging, so the ranking heading must appear.
  await page.goto(`/projects/${projectId}/evidence`);
  await page.getByRole("button", { name: /Run evidence pipeline|Re-run evidence/ }).click();
  await expect(page.getByRole("heading", { name: "Target ranking" })).toBeVisible({
    timeout: 180_000,
  });
  await expect(page.getByText("PTGS2").first()).toBeVisible();

  // 3. Structure: 5KIR chain A
  await page.goto(`/projects/${projectId}/structures`);
  await page.getByLabel("Search RCSB PDB").fill("PTGS2");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const hit = page
    .locator("ul li")
    .filter({ hasText: "5KIR" })
    .filter({ has: page.getByRole("button", { name: "Select" }) })
    .first();
  await expect(hit).toBeVisible({ timeout: 60_000 });
  await hit.getByRole("button", { name: "Select" }).click();
  await expect(page.getByText("Download PDB")).toBeVisible({ timeout: 90_000 });

  // 4. Compounds: curcumin plus the rofecoxib control
  await page.goto(`/projects/${projectId}/compounds`);
  await page.getByLabel("Search PubChem").fill("curcumin");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const curcumin = page.locator("ul li").filter({ hasText: "969516" }).first();
  await expect(curcumin).toBeVisible({ timeout: 60_000 });
  await curcumin.getByRole("button", { name: /Add/ }).click();
  await expect(page.getByText(/1 compound/)).toBeVisible({ timeout: 30_000 });

  await page.getByLabel("Search PubChem").fill("rofecoxib");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const rofecoxib = page.locator("ul li").filter({ hasText: "5090" }).first();
  await expect(rofecoxib).toBeVisible({ timeout: 60_000 });
  await rofecoxib.getByRole("button", { name: /Add/ }).click();
  await expect(page.getByText(/2 compounds/)).toBeVisible({ timeout: 30_000 });

  const controlRow = page.locator("tbody tr").filter({ hasText: "Rofecoxib" });
  await controlRow.locator("select").selectOption("control");
  await expect(controlRow).toContainText(/co-crystal redocking control/i, { timeout: 20_000 });

  // 5. Docking: one control ligand, low exhaustiveness to keep E2E fast but real.
  await page.goto(`/projects/${projectId}/docking`);
  await expect(page.getByText("Configure run")).toBeVisible({ timeout: 60_000 });
  await page.getByText("Advanced parameters").click();
  await page.getByLabel("Exhaustiveness").fill("2");
  await page.getByLabel("Poses").fill("3");
  await page.getByRole("button", { name: "Queue docking" }).click();
  await page.waitForURL(/\/docking\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(page.getByText(/succeeded/i).first()).toBeVisible({ timeout: 300_000 });
  await expect(page.getByText("Pose scores")).toBeVisible();
  await expect(page.getByText("Rofecoxib").first()).toBeVisible();

  // 6. Report + manifest
  await page.goto(`/projects/${projectId}/reports`);
  await page.getByRole("button", { name: "Generate report" }).click();
  await expect(page.getByText("Research report")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Docking summary")).toBeVisible();
  await expect(page.getByText("Limitations and caveats")).toBeVisible();

  const manifestResponse = await page.request.get(
    `/api/projects/${projectId}/reports/latest/manifest`
  );
  expect(manifestResponse.status()).toBe(200);
  const manifest = (await manifestResponse.json()) as { runs: unknown[]; assets: unknown[] };
  expect(manifest.runs.length).toBeGreaterThanOrEqual(4);
  expect(manifest.assets.length).toBeGreaterThanOrEqual(1);

  const actionable = consoleErrors.filter(
    (message) =>
      !/favicon|React DevTools|Download the React|Failed to load resource/i.test(message)
  );
  expect(actionable).toEqual([]);
  expect(badResponses).toEqual([]);
});
