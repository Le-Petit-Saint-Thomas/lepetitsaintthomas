import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";

const temporary: string[] = [];
afterEach(async () => { await Promise.all(temporary.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
async function isolatedResolve(moduleAnchor: string, runtimeRoot: string) {
  const root = await mkdtemp(path.join(tmpdir(), "mercurial-resolver-"));
  temporary.push(root);
  // Vitest changes module resolution. Exercise emitted JS in clean Node instead.
  for (const name of ["runtime-dependencies", "errors"]) {
    const source = await readFile(path.resolve(`lib/extraction-v2/${name}.ts`), "utf8");
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    await writeFile(path.join(root, `${name}.js`), js);
  }
  const source = `const {resolvePdfDependencies}=require(${JSON.stringify(path.join(root, "runtime-dependencies.js"))});
try { console.log(JSON.stringify({paths:resolvePdfDependencies(${JSON.stringify(moduleAnchor)},${JSON.stringify(runtimeRoot)})})); }
catch(e) { console.log(JSON.stringify({code:e.code,stage:e.stage,retry:e.retry})); }`;
  const { stdout } = await promisify(execFile)(process.execPath, ["-e", source], { cwd: root, env: { PATH: "", NODE_ENV: "production" } });
  return JSON.parse(stdout);
}

describe("PDF dependencies in a traced serverless application", () => {
  it.each(["", "apps/mercurial"])("resolves packaged dependencies when the bundled source path is virtual (%s)", async (appDirectory) => {
    const root = await mkdtemp(path.join(tmpdir(), "mercurial-runtime-"));
    temporary.push(root);
    const dependencies = path.join(root, appDirectory, "node_modules");
    await mkdir(dependencies, { recursive: true });
    await symlink(path.resolve("node_modules/unpdf"), path.join(dependencies, "unpdf"));
    await symlink(path.resolve("node_modules/pdfjs-dist"), path.join(dependencies, "pdfjs-dist"));
    await mkdir(path.join(dependencies, "@napi-rs"));
    await symlink(path.resolve("node_modules/@napi-rs/canvas"), path.join(dependencies, "@napi-rs/canvas"));
    const resolved = await isolatedResolve("/ROOT/apps/mercurial/lib/extraction-v2/pdf.ts", root);
    const require = createRequire(path.join(root, appDirectory, "package.json"));
    expect(resolved.paths).toEqual(["unpdf", "pdfjs-dist/legacy/build/pdf.mjs", "@napi-rs/canvas"].map(name => require.resolve(name)));
  });

  it("retains module-relative resolution when the caller has an unrelated working directory", async () => {
    const resolved = await isolatedResolve(path.resolve("lib/extraction-v2/pdf.ts"), tmpdir());
    expect(resolved.paths).toHaveLength(3);
    expect(resolved.paths.every((value: string) => path.isAbsolute(value))).toBe(true);
  });

  it("reports an infrastructure failure when no packaged dependencies exist", async () => {
    expect(await isolatedResolve("/missing/application/worker.ts", "/missing/runtime"))
      .toEqual({ code: "network", stage: "dependency_resolution", retry: "later" });
  });
});
