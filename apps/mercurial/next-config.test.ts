import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { findMonorepoRoot } from "./lib/find-monorepo-root";
import nextConfig from "./next.config";

const appRoot = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(appRoot, "../..");
const nextConfigSource = readFileSync(path.join(appRoot, "next.config.ts"), "utf8");
const requireFromApp = createRequire(path.join(appRoot, "package.json"));

let fixture: string | undefined;

afterEach(async () => {
  if (fixture) await rm(fixture, { recursive: true, force: true });
  fixture = undefined;
});

describe("racine Turbopack de next.config.ts", () => {
  test("n'exporte que la config par défaut pour rester chargeable en CJS", () => {
    expect(nextConfigSource).toMatch(/export default nextConfig/);
    expect(nextConfigSource).not.toMatch(/export function /);
    expect(nextConfigSource).toMatch(/typeof __dirname === "string"/);
    expect(nextConfigSource).toMatch(/import\.meta\.url/);
    expect(nextConfigSource).not.toMatch(/findMonorepoRoot\(process\.cwd\(\)\)/);
  });

  test("épingle la racine du monorepo pour Turbopack et le file tracing", () => {
    const root = nextConfig.turbopack?.root;
    expect(root).toBe(workspaceRoot);
    expect(root).toBe(findMonorepoRoot(appRoot));
    expect(nextConfig.outputFileTracingRoot).toBe(workspaceRoot);
    expect(root && existsSync(path.join(root, "pnpm-workspace.yaml"))).toBe(true);
  });

  test("transpile les packages workspace nécessaires à la connexion", () => {
    expect(nextConfig.transpilePackages).toEqual(
      expect.arrayContaining(["@lpst/mercurial-auth", "@lpst/mercurial-database", "@lpst/mercurial-design-system"])
    );
  });

  test("conserve le mode strict et les routes typées", () => {
    expect(nextConfig.reactStrictMode).toBe(true);
    expect(nextConfig.typedRoutes).toBe(true);
  });

  test("sert /favicon.ico via l'icône de l'application", async () => {
    const rewrites = nextConfig.rewrites;
    expect(rewrites).toEqual(expect.any(Function));
    const resolved = await rewrites?.();
    expect(resolved).toEqual([{ source: "/favicon.ico", destination: "/icon" }]);
  });

  test("en CJS, le répertoire du fichier config gagne sur un cwd parent au lockfile vide", async () => {
    fixture = await mkdtemp(path.join(os.tmpdir(), "invoice-next-config-cjs-"));
    const workspace = path.join(fixture, "projects", "invoice-inventory-tracker");
    const app = path.join(workspace, "apps", "app");
    await mkdir(path.join(app, "lib"), { recursive: true });
    await writeFile(
      path.join(fixture, "package-lock.json"),
      `${JSON.stringify({ name: "firstmate", lockfileVersion: 3, requires: true, packages: {} })}\n`
    );
    await writeFile(path.join(workspace, "pnpm-workspace.yaml"), "packages:\n  - 'apps/*'\n");

    const { loadBindings } = requireFromApp("next/dist/build/swc") as {
      loadBindings: () => Promise<{
        transform: (
          src: string,
          options: Record<string, unknown>
        ) => Promise<{ code: string }>;
      }>;
    };
    const bindings = await loadBindings();
    const swcOptions = {
      jsc: { parser: { syntax: "typescript" } },
      module: { type: "commonjs" },
      isModule: "unknown",
    };
    const helper = await bindings.transform(
      readFileSync(path.join(appRoot, "lib/find-monorepo-root.ts"), "utf8"),
      swcOptions
    );
    const compiledConfig = await bindings.transform(nextConfigSource, swcOptions);
    expect(compiledConfig.code).toContain('require("./lib/find-monorepo-root")');
    await writeFile(path.join(app, "lib/find-monorepo-root.cjs"), helper.code);
    const compiledConfigPath = path.join(app, "next.config.compiled.cjs");
    await writeFile(
      compiledConfigPath,
      compiledConfig.code.replace(
        'require("./lib/find-monorepo-root")',
        'require("./lib/find-monorepo-root.cjs")'
      )
    );

    const printed = execFileSync(
      process.execPath,
      [
        "-e",
        `process.chdir(${JSON.stringify(fixture)}); const loaded = require(${JSON.stringify(compiledConfigPath)}); const config = loaded.default || loaded; process.stdout.write(config.turbopack.root);`,
      ],
      { encoding: "utf8", cwd: fixture }
    );

    expect(realpathSync(printed)).toBe(realpathSync(workspace));
  });
});

