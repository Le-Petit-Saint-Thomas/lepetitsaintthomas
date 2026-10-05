import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Next.js walks to the outermost lockfile when turbopack.root is unset.
 * An empty npm lockfile (`packages: {}`) is not a workspace and must not
 * become the bundler root; `pnpm-workspace.yaml` is the package boundary.
 */
export function isUsableNpmLockfile(lockfilePath: string): boolean {
  if (path.basename(lockfilePath) !== "package-lock.json") {
    return false;
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(lockfilePath, "utf8"));
    if (!parsed || typeof parsed !== "object") {
      return false;
    }
    const packages = (parsed as { packages?: unknown }).packages;
    if (!packages || typeof packages !== "object" || Array.isArray(packages)) {
      return false;
    }
    return Object.keys(packages).length > 0;
  } catch {
    return false;
  }
}

export function findMonorepoRoot(startDir: string): string {
  let current = path.resolve(startDir);
  while (true) {
    if (existsSync(path.join(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error(
        "Impossible de trouver pnpm-workspace.yaml : Next.js doit s'exécuter dans le monorepo invoice."
      );
    }
    current = parent;
  }
}
