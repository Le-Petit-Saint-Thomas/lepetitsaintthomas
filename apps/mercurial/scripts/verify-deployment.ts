import { execFile, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { syntheticFaxPdf, syntheticInvoice, syntheticPdf } from "../lib/testing/synthetic-pdf";
import { hasVisibleInk } from "../lib/testing/rendered-text";
import { PDF_WORKER_SOURCE } from "../lib/extraction/worker-source";
import { verifyRuntimeLogging } from "./verify-runtime-logging";
import { copyStandaloneRuntime } from "./copy-standalone-runtime";

/** Smoke the files actually traced by Next, without access to the source node_modules. */
async function main() {
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Error("Use Node 22 or newer: unpdf requires it.");
  // This unbundled entrypoint must survive alongside the standalone HTTP app.
  const workerHelp = await promisify(execFile)(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/import-codex.ts", "--help"], {
    cwd: process.cwd(), timeout: 15_000, env: { PATH: "", NODE_ENV: "production" },
  });
  if (!workerHelp.stdout.includes("Mercurial scheduled imports") || workerHelp.stderr) throw new Error("Codex worker entrypoint failed");
  const routes = ["mercurial/documents", "mailboxes/[id]/sync", "mailboxes/google/callback"];
  const required = ["package.json", "dist/index.cjs", "dist/index.mjs", "dist/pdfjs.mjs"];
  const packages = ["unpdf", "pdfjs-dist", "@napi-rs/canvas"];
  const diagnostic = ".next/server/app/api/mercurial/diagnostics/pdf/route.js.nft.json";
  if (existsSync(diagnostic)) routes.push("mercurial/diagnostics/pdf");
  const tracedAbsolute = new Set<string>();
  for (const route of routes) {
    const trace = path.resolve(".next/server/app/api", route, "route.js.nft.json");
    const files: string[] = JSON.parse(await readFile(trace, "utf8")).files;
    const included = new Set<string>();
    for (const file of files) {
      const absolute = path.resolve(path.dirname(trace), file);
      for (const name of packages) {
        const marker = `${path.sep}node_modules${path.sep}${name}${path.sep}`;
        const at = absolute.lastIndexOf(marker);
        if (at < 0) continue;
        const relative = `${name}/${absolute.slice(at + marker.length)}`;
        included.add(relative); tracedAbsolute.add(absolute);
      }
      const native = absolute.match(/node_modules[/\\](@napi-rs[/\\]canvas-[^/\\]+)[/\\](.+)$/);
      if (native) {
        const relative = `${native[1]!.replaceAll("\\", "/")}/${native[2]!.replaceAll("\\", "/")}`;
        included.add(relative); tracedAbsolute.add(absolute);
      }
    }
    for (const file of required) if (!included.has(`unpdf/${file}`)) throw new Error(`${route}: missing traced unpdf/${file}`);
    for (const file of ["package.json", "legacy/build/pdf.mjs", "standard_fonts/LiberationSans-Regular.ttf", "wasm/jbig2.wasm"])
      if (!included.has(`pdfjs-dist/${file}`)) throw new Error(`${route}: missing traced pdfjs-dist/${file}`);
    for (const file of ["package.json", "index.js"])
      if (!included.has(`@napi-rs/canvas/${file}`)) throw new Error(`${route}: missing traced @napi-rs/canvas/${file}`);
    if (![...included].some((file) => /^@napi-rs\/canvas-[^/]+\/skia\..+\.node$/.test(file)))
      throw new Error(`${route}: missing traced native canvas binary`);
  }
  const runtime = await mkdtemp(path.join(os.tmpdir(), "invoice-packaging-"));
  try {
    const runtimeApp = path.join(runtime, "apps/mercurial");
    const repository = path.resolve("../..");
    for (const source of tracedAbsolute) {
      const relative = path.relative(repository, source);
      if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Traced package is outside the application repository");
      const target = path.join(runtime, relative);
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(source, target);
    }
    const pdf = path.join(runtimeApp, "synthetic.pdf");
    await mkdir(runtimeApp, { recursive: true });
    await writeFile(pdf, syntheticInvoice());
    await writeFile(path.join(runtimeApp, "scan.pdf"), syntheticPdf([], true));
    const source = `import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
const require = createRequire(pathToFileURL(process.cwd() + "/runtime.cjs"));
const { getDocumentProxy, extractText } = await import(pathToFileURL(require.resolve("unpdf")).href);
const doc = await getDocumentProxy(new Uint8Array(await readFile("synthetic.pdf")));
const result = await extractText(doc, { mergePages: true });
if (!result.text.includes("Farine") || result.totalPages !== 1) throw new Error("Packaged PDF reader failed");
process.stdout.write("ok");`;
    const result = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", source], {
      cwd: runtimeApp, timeout: 15_000, env: { PATH: "", NODE_ENV: "production" },
    });
    if (result.stdout !== "ok") throw new Error("Unexpected packaged PDF reader output");
    const anchoredRequire = createRequire(pathToFileURL(path.join(runtimeApp, ".next/server/chunks/entry.cjs")));
    const dependencyPaths = ["unpdf", "pdfjs-dist/legacy/build/pdf.mjs", "@napi-rs/canvas"].map((name) => anchoredRequire.resolve(name));
    async function runWorker(input: Buffer, mode: "read" | "render" | "render-jpeg") {
      const child = spawn(process.execPath, ["--max-old-space-size=256", "--input-type=module", "-e", PDF_WORKER_SOURCE, mode, "1", ...dependencyPaths], {
        cwd: runtime, stdio: ["pipe", "pipe", "pipe"],
        env: { PATH: "", NODE_OPTIONS: "", NODE_ENV: "production", DISABLE_SYSTEM_FONTS_LOAD: "1" },
      });
      const output: Buffer[] = [];
      const errors: Buffer[] = [];
      child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
      child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
      const timer = setTimeout(() => child.kill("SIGKILL"), 30_000);
      const finished = new Promise<number | null>((resolve, reject) => { child.on("close", resolve); child.on("error", reject); });
      child.stdin.end(input);
      const status = await finished.finally(() => clearTimeout(timer));
      if (status !== 0) throw new Error(`Packaged PDF worker failed: ${Buffer.concat(output).toString("utf8").slice(0, 500)} ${Buffer.concat(errors).toString("utf8").slice(0, 500)}`);
      return JSON.parse(Buffer.concat(output).toString("utf8")) as { pages?: Array<{ image?: string }>; image?: string };
    }
    const scan = await runWorker(syntheticPdf([], true), "read");
    const png = scan.pages?.[0]?.image;
    if (!png?.startsWith("data:image/png;base64,") || Buffer.from(png.split(",")[1]!, "base64").subarray(0, 8).toString("hex") !== "89504e470d0a1a0a")
      throw new Error("Packaged scan renderer failed");
    const text = await runWorker(syntheticInvoice(), "render");
    if (!text.image || !await hasVisibleInk(text.image)) throw new Error("Packaged PDF text rendered blank");
    const jpeg = await runWorker(syntheticInvoice(), "render-jpeg");
    if (!jpeg.image?.startsWith("data:image/jpeg;base64,") || Buffer.from(jpeg.image.split(",")[1]!, "base64").subarray(0, 3).toString("hex") !== "ffd8ff")
      throw new Error("Packaged JPEG renderer failed");
    if (!await hasVisibleInk(jpeg.image)) throw new Error("Packaged PDF JPEG rendered blank");
    for (const mode of ["read", "render", "render-jpeg"] as const) {
      const fax = await runWorker(syntheticFaxPdf(), mode);
      const faxImage = mode === "read" ? fax.pages?.[0]?.image : fax.image;
      if (!faxImage || !await hasVisibleInk(faxImage)) throw new Error(`Packaged CCITT fax ${mode} rendered blank`);
    }
    // Run the same isolated standalone server that the Docker image contains.
    const standaloneApp = await copyStandaloneRuntime(process.cwd(), runtime);
    await verifyRuntimeLogging(standaloneApp);
    console.info(`Deployment packaging verified: ${routes.length} route traces; isolated PDF extraction, PNG/JPEG rendering and visible text; Node ${process.versions.node}.`);
  } finally { await rm(runtime, { recursive: true, force: true }); }
}
void main().catch((error) => { console.error(error instanceof Error ? error.message : "Packaging check failed"); process.exitCode = 1; });
