/**
 * Lighthouse performance audit for the running production build.
 *
 *   pnpm start        # or pnpm dev
 *   pnpm perf
 *
 * Requires Google Chrome. Set CHROME_PATH if it is not in the default location.
 * The authenticated project audit reuses the Playwright storage state created by
 * `pnpm e2e:setup` (or `pnpm e2e`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const base = process.env.PERF_BASE_URL || "http://localhost:3000";
const chromePath =
  process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const outDir = join(process.cwd(), ".data", "lighthouse");
mkdirSync(outDir, { recursive: true });

if (!existsSync(chromePath)) {
  console.error(`Chrome not found at ${chromePath}. Set CHROME_PATH.`);
  process.exit(1);
}

const targets = [
  { name: "home-desktop", url: `${base}/`, preset: "desktop" },
  { name: "demo-desktop", url: `${base}/demo`, preset: "desktop" },
  { name: "home-mobile", url: `${base}/` },
  { name: "demo-mobile", url: `${base}/demo` },
];

const statePath = join(process.cwd(), "e2e", ".auth", "state.json");
const contextPath = join(process.cwd(), "e2e", ".auth", "context.json");
if (existsSync(statePath) && existsSync(contextPath)) {
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  const context = JSON.parse(readFileSync(contextPath, "utf8"));
  const cookie = state.cookies
    .filter((entry) => entry.domain.includes("localhost"))
    .map((entry) => `${entry.name}=${entry.value}`)
    .join("; ");
  if (cookie && context.projectId) {
    targets.push({
      name: "project-desktop",
      url: `${base}/projects/${context.projectId}`,
      preset: "desktop",
      cookie,
    });
  }
}

const chrome = await chromeLauncher.launch({
  chromePath,
  chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
});

const summary = [];
try {
  for (const target of targets) {
    const flags = {
      port: chrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      ...(target.preset ? { preset: target.preset } : {}),
      ...(target.cookie ? { extraHeaders: { Cookie: target.cookie } } : {}),
    };
    const runner = await lighthouse(target.url, flags);
    if (!runner?.lhr) throw new Error(`Lighthouse returned no report for ${target.url}`);
    const lhr = runner.lhr;
    writeFileSync(join(outDir, `${target.name}.json`), JSON.stringify(lhr, null, 2));
    summary.push({
      target: target.name,
      performance: Math.round((lhr.categories.performance?.score ?? 0) * 100),
      accessibility: Math.round((lhr.categories.accessibility?.score ?? 0) * 100),
      "best-practices": Math.round((lhr.categories["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((lhr.categories.seo?.score ?? 0) * 100),
      LCP: lhr.audits["largest-contentful-paint"]?.displayValue ?? "—",
      CLS: lhr.audits["cumulative-layout-shift"]?.displayValue ?? "—",
      TBT: lhr.audits["total-blocking-time"]?.displayValue ?? "—",
      "speed-index": lhr.audits["speed-index"]?.displayValue ?? "—",
    });
  }
} finally {
  await chrome.kill();
}

console.table(summary);
