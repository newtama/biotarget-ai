import { mkdirSync, readFileSync } from "fs";
import { join } from "path";
import { test, expect } from "@playwright/test";

function readContext() {
  return JSON.parse(
    readFileSync(join(process.cwd(), "e2e", ".auth", "context.json"), "utf8")
  ) as { projectId: string; projectName: string };
}

const widths = [360, 768, 1280];

test("no horizontal overflow at 360, 768 and 1280", async ({ page }) => {
  test.setTimeout(5 * 60 * 1000);
  mkdirSync(join(process.cwd(), "e2e", "screenshots"), { recursive: true });
  const context = readContext();

  const pages = [
    { path: "/", name: "home", expect: "From a gene list" },
    { path: "/demo", name: "demo", expect: "COX-2, from a gene panel" },
    { path: "/dashboard", name: "dashboard", expect: "Your projects" },
    { path: "/projects", name: "projects", expect: "E2E smoke" },
    { path: `/projects/${context.projectId}`, name: "project", expect: context.projectName },
    { path: `/projects/${context.projectId}/data`, name: "data", expect: "Import dataset" },
    { path: "/settings", name: "settings", expect: "Data & privacy" },
    { path: "/system", name: "system", expect: "Job queue" },
  ];

  const overflows: string[] = [];

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const entry of pages) {
      await page.goto(entry.path);
      await page.waitForLoadState("domcontentloaded");
      await expect(page.getByText(entry.expect).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(250);

      const overflow = await page.evaluate(
        () =>
          Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
          window.innerWidth
      );
      if (overflow > 1) overflows.push(`${entry.name}@${width}px: +${overflow}px`);

      await page.screenshot({
        path: join(process.cwd(), "e2e", "screenshots", `${entry.name}-${width}.png`),
        fullPage: false,
      });

      if (entry.name === "demo" && width === 360) {
        for (const section of ["ranking", "compounds", "docking"]) {
          await page.locator(`#${section}`).screenshot({
            path: join(process.cwd(), "e2e", "screenshots", `demo-${section}-360.png`),
          });
        }
      }
    }
  }

  expect(overflows, overflows.join("\n")).toEqual([]);
});
