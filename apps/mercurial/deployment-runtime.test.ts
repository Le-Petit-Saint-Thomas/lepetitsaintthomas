import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const appRoot = path.dirname(fileURLToPath(import.meta.url));

describe("Mercurial container runtime", () => {
  test("keeps the qualified Node 22 runtime in the package and container", async () => {
    const manifest = JSON.parse(await readFile(path.join(appRoot, "package.json"), "utf8"));
    const dockerfile = await readFile(path.join(appRoot, "Dockerfile"), "utf8");
    expect(manifest.engines.node).toBe("22.x");
    expect(dockerfile).toContain("ARG NODE_VERSION=22.23.3-bookworm-slim");
    expect(dockerfile).toContain("USER node");
    expect(dockerfile).toContain('"apps/mercurial/server.js"');
  });
});
