import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { test as setup, expect } from "@playwright/test";
import postgres from "postgres";

try {
  const load = (process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  load?.();
} catch {
  // The shell may already provide the database URL.
}

const email = "e2e-biotarget@example.com";
const password = "Research123!";
const authDir = join(process.cwd(), "e2e", ".auth");

setup("prepare an authenticated project", async ({ page }) => {
  mkdirSync(authDir, { recursive: true });

  // Reuse the account when it exists; otherwise create it once.
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  const loggedIn = await page
    .waitForURL("**/dashboard", { timeout: 12_000 })
    .then(() => true)
    .catch(() => false);

  if (!loggedIn) {
    await page.goto("/register");
    await page.getByLabel("Name").fill("E2E Researcher");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard", { timeout: 30_000 });
  }

  await expect(page.getByRole("heading", { name: /Good to see you/ })).toBeVisible();

  // Remove previous runs so the test database stays readable and each run is
  // genuinely isolated. Project deletion cascades to runs and artefacts in the DB.
  if (process.env.POSTGRES_URL) {
    const sql = postgres(process.env.POSTGRES_URL, { prepare: false, max: 1 });
    try {
      await sql`
        delete from projects
        where name like 'E2E smoke %'
          and owner_id = (select id from "user" where email = ${email})
      `;
    } catch (error) {
      console.warn("Could not clean previous E2E projects", error);
    } finally {
      await sql.end();
    }
  }

  // A fresh project per run keeps the smoke test independent of previous data.
  const projectName = `E2E smoke ${Date.now()}`;
  await page.goto("/projects/new");
  await page.getByLabel("Project name").fill(projectName);
  await page
    .getByLabel("Research question")
    .fill(
      "Can an evidence-traceable workflow prioritise COX-2 (PTGS2) and compare natural compounds for an exploratory structure-based analysis?"
    );
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 30_000 });

  const projectId = page.url().split("/projects/")[1]?.split("/")[0];
  expect(projectId).toBeTruthy();

  await page.context().storageState({ path: join(authDir, "state.json") });
  writeFileSync(
    join(authDir, "context.json"),
    JSON.stringify({ projectId, projectName, email }, null, 2),
    "utf8"
  );
});
