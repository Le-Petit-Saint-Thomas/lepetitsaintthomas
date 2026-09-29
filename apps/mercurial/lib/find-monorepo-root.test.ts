import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { findMonorepoRoot, isUsableNpmLockfile } from "./find-monorepo-root";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(appRoot, "../..");
const requireFromApp = createRequire(path.join(appRoot, "package.json"));

let fixture: string | undefined;

afterEach(async () => {
  if (fixture) await rm(fixture, { recursive: true, force: true });
  fixture = undefined;
});

async function nestedLockfileLayout() {
  fixture = await mkdtemp(path.join(os.tmpdir(), "invoice-nested-lock-"));
  const workspace = path.join(fixture, "projects", "invoice-inventory-tracker");
  const app = path.join(workspace, "apps", "app");
  await mkdir(app, { recursive: true });
  await writeFile(
    path.join(fixture, "package-lock.json"),
    `${JSON.stringify(
      {
        name: "firstmate",
        lockfileVersion: 3,
        requires: true,
        packages: {},
      },
      null,
      2
    )}\n`
  );
  await writeFile(path.join(workspace, "pnpm-workspace.yaml"), "packages:\n  - 'apps/*'\n");
  await writeFile(path.join(workspace, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  return { parent: fixture, workspace, app };
}

describe("racine du monorepo pnpm", () => {
  test("s'arrête au pnpm-workspace.yaml depuis l'app, la racine et une route", () => {
    expect(findMonorepoRoot(appRoot)).toBe(workspaceRoot);
    expect(findMonorepoRoot(workspaceRoot)).toBe(workspaceRoot);
    expect(findMonorepoRoot(path.join(appRoot, "app/sign-in"))).toBe(workspaceRoot);
  });

  test("ignore un package-lock.json parent vide et non-workspace", async () => {
    const { parent, workspace, app } = await nestedLockfileLayout();
    expect(isUsableNpmLockfile(path.join(parent, "package-lock.json"))).toBe(false);
    expect(findMonorepoRoot(app)).toBe(workspace);
    expect(findMonorepoRoot(workspace)).toBe(workspace);
    // TMPDIR may itself be inside a workspace; the filesystem root has no parent to adopt.
    expect(() => findMonorepoRoot(path.parse(parent).root)).toThrow(/pnpm-workspace.yaml/);
  });

  test("Next.js choisirait le lockfile parent ; pnpm-workspace.yaml doit gagner", async () => {
    const { parent, workspace, app } = await nestedLockfileLayout();
    const { findRootDirAndLockFiles } = requireFromApp("next/dist/lib/find-root.js") as {
      findRootDirAndLockFiles: (cwd: string) => { rootDir: string; lockFiles: string[] };
    };
    const inferred = findRootDirAndLockFiles(app);
    // Next can walk even farther when TMPDIR has additional ancestor lockfiles.
    expect(realpathSync(inferred.rootDir)).not.toBe(realpathSync(workspace));
    expect(path.relative(realpathSync(inferred.rootDir), realpathSync(parent))).not.toMatch(/^\.\.(?:[/\\]|$)/);
    expect(inferred.lockFiles.map((file) => realpathSync(file))).toContain(realpathSync(path.join(parent, "package-lock.json")));
    expect(realpathSync(findMonorepoRoot(app))).toBe(realpathSync(workspace));
  });

  test("refuse un package-lock.json npm sans packages", async () => {
    fixture = await mkdtemp(path.join(os.tmpdir(), "invoice-empty-lock-"));
    const emptyLock = path.join(fixture, "package-lock.json");
    await writeFile(
      emptyLock,
      `${JSON.stringify({ name: "firstmate", lockfileVersion: 3, requires: true, packages: {} })}\n`
    );
    expect(isUsableNpmLockfile(emptyLock)).toBe(false);
    await writeFile(
      emptyLock,
      `${JSON.stringify({
        name: "app",
        lockfileVersion: 3,
        requires: true,
        packages: { "": { name: "app" } },
      })}\n`
    );
    expect(isUsableNpmLockfile(emptyLock)).toBe(true);
    expect(isUsableNpmLockfile(path.join(workspaceRoot, "pnpm-lock.yaml"))).toBe(false);
  });
});
