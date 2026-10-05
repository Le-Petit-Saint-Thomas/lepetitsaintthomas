import { execFile } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, readlink, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, test } from "vitest";
import { copyStandaloneRuntime } from "./copy-standalone-runtime";

let directory: string | undefined;
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

async function fixture() {
  directory = await mkdtemp(path.join(os.tmpdir(), "mercurial-standalone-links-"));
  const source = path.join(directory, "source");
  const runtime = path.join(directory, "runtime");
  const standalone = path.join(source, ".next/standalone");
  const app = path.join(standalone, "apps/mercurial");
  await mkdir(path.join(app, "node_modules"), { recursive: true });
  await mkdir(runtime);
  async function file(location: string, contents: string) {
    await mkdir(path.dirname(location), { recursive: true });
    await writeFile(location, contents);
  }
  async function link(location: string, target: string) {
    await mkdir(path.dirname(location), { recursive: true });
    await symlink(path.relative(path.dirname(location), target), location, "dir");
  }
  const next = path.join(standalone, "node_modules/.pnpm/next@fixture/node_modules/next");
  const helper = path.join(standalone, "node_modules/.pnpm/helpers@fixture/node_modules/@swc/helpers");
  const pdf = path.join(standalone, "node_modules/.pnpm/unpdf@fixture/node_modules/unpdf");
  await file(path.join(next, "package.json"), JSON.stringify({ name: "next", main: "dist/shared/lib/constants.js" }));
  await file(path.join(next, "dist/shared/lib/constants.js"), `module.exports = {
    value: require("@swc/helpers/_/_interop_require_default"),
    helperPath: require.resolve("@swc/helpers/_/_interop_require_default")
  };`);
  await file(path.join(helper, "package.json"), JSON.stringify({ name: "@swc/helpers", exports: { "./_/_interop_require_default": "./_/interop.js" } }));
  await file(path.join(helper, "_/interop.js"), 'module.exports = "packaged-helper";');
  await file(path.join(pdf, "package.json"), JSON.stringify({ name: "unpdf", main: "index.js" }));
  await file(path.join(pdf, "index.js"), 'module.exports = "standalone-pdf";');
  const nextLink = path.join(app, "node_modules/next");
  await link(nextLink, next);
  await link(path.join(next, "../@swc/helpers"), helper);
  await link(path.join(app, "node_modules/unpdf"), pdf);
  await file(path.join(app, "server.js"), 'process.stdout.write(JSON.stringify({ next: require("next"), pdf: require("unpdf") }));');
  await file(path.join(source, ".next/static/chunk.js"), "synthetic-static-asset");
  await file(path.join(source, "public/asset.txt"), "synthetic-public-asset");
  return { source, runtime, standalone, app, nextLink, next };
}

describe("standalone copy isolation", () => {
  test("preserves pnpm transitive sibling helpers after the source checkout disappears", async () => {
    const f = await fixture();
    const expectedLink = await readlink(f.nextLink);
    const app = await copyStandaloneRuntime(f.source, f.runtime);
    await rm(f.source, { recursive: true, force: true });
    const { stdout } = await promisify(execFile)(process.execPath, [path.join(app, "server.js")], {
      encoding: "utf8", timeout: 5_000, env: { NODE_ENV: "production", PATH: "" },
    });
    const result = JSON.parse(stdout) as { next: { value: string; helperPath: string }; pdf: string };
    expect(result.next.value).toBe("packaged-helper");
    expect(result.pdf).toBe("standalone-pdf");
    const copyRoot = await realpath(path.join(f.runtime, "standalone"));
    expect(result.next.helperPath.startsWith(copyRoot + path.sep)).toBe(true);
    expect((await lstat(path.join(app, "node_modules/next"))).isSymbolicLink()).toBe(true);
    expect(await readlink(path.join(app, "node_modules/next"))).toBe(expectedLink);
    expect(await readFile(path.join(app, ".next/static/chunk.js"), "utf8")).toBe("synthetic-static-asset");
    expect(await readFile(path.join(app, "public/asset.txt"), "utf8")).toBe("synthetic-public-asset");
  });

  test("keeps the earlier PDF trace tree intact and refuses to reuse a qualified tree", async () => {
    const f = await fixture();
    const trace = path.join(f.runtime, "apps/mercurial/node_modules/unpdf/index.js");
    await mkdir(path.dirname(trace), { recursive: true });
    await writeFile(trace, "pdf-trace-sentinel");
    const sourceLink = await readlink(f.nextLink);
    const app = await copyStandaloneRuntime(f.source, f.runtime);
    expect(app).toBe(path.join(f.runtime, "standalone/apps/mercurial"));
    expect(await readFile(trace, "utf8")).toBe("pdf-trace-sentinel");
    expect(await readlink(f.nextLink)).toBe(sourceLink);
    expect(await readFile(path.join(f.next, "package.json"), "utf8")).toContain('"name":"next"');
    await expect(copyStandaloneRuntime(f.source, f.runtime)).rejects.toThrow("EEXIST");
    expect(await readFile(trace, "utf8")).toBe("pdf-trace-sentinel");
  });

  test.each(["absolute", "relative"])("rejects %s escaping directory links before copying assets and leaves private targets untouched", async (kind) => {
    const f = await fixture();
    const outside = path.join(directory!, "outside");
    await mkdir(outside);
    const privateFile = path.join(outside, "private-sentinel");
    await writeFile(privateFile, "outside-sentinel", { mode: 0o600 });
    const before = await stat(privateFile);
    const target = kind === "absolute" ? outside : path.relative(f.app, outside);
    await symlink(target, path.join(f.app, ".next"), "dir");
    await expect(copyStandaloneRuntime(f.source, f.runtime)).rejects.toThrow("Standalone symlink leaves runtime tree");
    expect(await readFile(privateFile, "utf8")).toBe("outside-sentinel");
    const after = await stat(privateFile);
    expect({ mode: after.mode, uid: after.uid, gid: after.gid }).toEqual({ mode: before.mode, uid: before.uid, gid: before.gid });
    await expect(stat(path.join(outside, "static"))).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readlink(path.join(f.app, ".next"))).toBe(target);
  });
});
