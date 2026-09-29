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
      "@repo": path.resolve(appRoot, "../../packages"),
    },
  },
  test: {
    environment: "node",
    server: {
      deps: {
        inline: [/@repo\/design-system/],
      },
    },
  },
});
