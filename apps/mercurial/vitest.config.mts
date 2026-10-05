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
      "@repo": path.resolve(appRoot, "../../libs/mercurial"),
    },
  },
  test: {
    environment: "node",
    // Each file can own PostgreSQL clients and bounded PDF child processes.
    // Keep concurrent suites within local and CI memory/connection budgets.
    maxWorkers: 2,
    server: {
      deps: {
        inline: [/@repo\/design-system/],
      },
    },
  },
});
