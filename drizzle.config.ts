import type { Config } from "drizzle-kit";

// Node 20.12+ can load .env without an extra dependency. Drizzle Kit runs
// outside Next, so the app's automatic env loading is not available here.
try {
  const load = (process as NodeJS.Process & { loadEnvFile?: (path?: string) => void }).loadEnvFile;
  load?.();
} catch {
  // A missing .env is fine when the environment is provided by the shell.
}

export default {
  dialect: "postgresql",
  schema: "./src/lib/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.POSTGRES_URL!,
  },
  strict: true,
  verbose: true,
} satisfies Config;
