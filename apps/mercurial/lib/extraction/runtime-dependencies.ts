import { createRequire } from "node:module";
import path from "node:path";
import { ExtractionError } from "./errors";

/** Next can replace source filenames with /ROOT/... virtual build paths. Resolve
 * from the real runtime layout as well as the source anchor used by local CLIs. */
export function resolvePdfDependencies(moduleAnchor: string, runtimeRoot = process.cwd()): string[] {
  const anchors = [moduleAnchor, path.join(runtimeRoot, "package.json"), path.join(runtimeRoot, "apps/mercurial/package.json")];
  for (const anchor of anchors) {
    try {
      const require = createRequire(anchor);
      return ["unpdf", "pdfjs-dist/legacy/build/pdf.mjs", "@napi-rs/canvas"].map(name => require.resolve(name));
    } catch { /* Try the next known application layout, never a remote fallback. */ }
  }
  throw new ExtractionError("network", "PDF worker dependencies unavailable", "dependency_resolution");
}
