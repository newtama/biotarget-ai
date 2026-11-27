import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.POSTGRES_URL as string;

if (!connectionString) {
  throw new Error("POSTGRES_URL environment variable is not set");
}

const globalForDb = globalThis as unknown as {
  __biotargetSql?: ReturnType<typeof postgres>;
};

// One pool per process. `prepare: false` keeps the app compatible with
// transaction-mode poolers (Neon, PgBouncer) without a second code path.
const client =
  globalForDb.__biotargetSql ??
  postgres(connectionString, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__biotargetSql = client;
}

export const db = drizzle(client, { schema });
export const sql = client;
