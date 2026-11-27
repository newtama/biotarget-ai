import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    env: {
      POSTGRES_URL: "postgresql://dev_user:dev_password@localhost:5432/postgres_dev",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
      VITEST: "true",
    },
  },
});
