import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const appRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": appRoot,
      "@lpst/mercurial-auth": path.resolve(appRoot, "../../libs/mercurial/auth"),
      "@lpst/mercurial-database": path.resolve(appRoot, "../../libs/mercurial/database"),
      "@lpst/mercurial-design-system": path.resolve(appRoot, "../../libs/mercurial/design-system"),
    },
  },
  test: {
    environment: "node",
    // Each file can own PostgreSQL clients and bounded PDF child processes.
    // Keep concurrent suites within local and CI memory/connection budgets.
    maxWorkers: process.env.MERCURIAL_TEST_WORKERS === "1" ? 1 : 2,
    server: {
      deps: {
        inline: [/@lpst\/mercurial-design-system/, /@neondatabase\/auth/],
      },
    },
  },
});
