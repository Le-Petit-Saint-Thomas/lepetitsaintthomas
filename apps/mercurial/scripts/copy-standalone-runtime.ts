import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readlink, realpath } from "node:fs/promises";
import path from "node:path";

function inside(directory: string, target: string): boolean {
  const relative = path.relative(directory, target);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function verifySymlinks(directory: string): Promise<void> {
  const root = path.resolve(directory);
  const resolvedRoot = await realpath(root);
  async function visit(current: string): Promise<void> {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const file = path.join(current, entry.name);
      if (entry.isSymbolicLink()) {
        const target = await readlink(file);
        const failure = `Standalone symlink leaves runtime tree: ${path.relative(root, file)}`;
        if (path.isAbsolute(target) || !inside(root, path.resolve(current, target))) throw new Error(failure);
        let resolved: string;
        try { resolved = await realpath(file); }
        catch { throw new Error(failure); }
        if (!inside(resolvedRoot, resolved)) throw new Error(failure);
      } else if (entry.isDirectory()) {
        await visit(file);
      }
    }
  }
  await visit(root);
}

export async function copyStandaloneRuntime(applicationDirectory: string, runtimeDirectory: string): Promise<string> {
  // Keep the complete pnpm graph separate from the earlier PDF trace fixture.
  // A fresh directory also prevents a rerun from reusing qualified files.
  const standalone = path.join(runtimeDirectory, "standalone");
  await mkdir(standalone);
  const runtimeApp = path.join(standalone, "apps/mercurial");
  const preserveLinks = { recursive: true, dereference: false, verbatimSymlinks: true };
  await cp(path.join(applicationDirectory, ".next/standalone"), standalone, preserveLinks);
  // Check directory links before writing assets through their destination paths.
  await verifySymlinks(standalone);
  await cp(path.join(applicationDirectory, ".next/static"), path.join(runtimeApp, ".next/static"), preserveLinks);
  if (existsSync(path.join(applicationDirectory, "public"))) {
    await cp(path.join(applicationDirectory, "public"), path.join(runtimeApp, "public"), preserveLinks);
  }
  await verifySymlinks(standalone);
  return runtimeApp;
}
