import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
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

  test("passes an explicit canonical synthetic origin to skipped-validation builds", async () => {
    const dockerfile = await readFile(path.join(appRoot, "Dockerfile"), "utf8");
    const instruction = dockerfile.replaceAll(/\\\r?\n/g, " ").split("\n")
      .find((line) => line.startsWith("RUN pnpm --filter @lpst/mercurial-database build"));
    expect(instruction).toBeDefined();
    const directory = await mkdtemp(path.join(os.tmpdir(), "mercurial-build-env-"));
    try {
      // Execute the actual Docker RUN assignment chain, replacing only pnpm.
      // The stub models auth's eager URL constructor without building Next.
      await writeFile(path.join(directory, "pnpm"), `#!/usr/bin/env node
const target = process.argv[3];
if (target === "@lpst/mercurial") {
  const origin = new URL(process.env.MERCURIAL_URL);
  process.stdout.write(JSON.stringify({ skip: process.env.SKIP_ENV_VALIDATION, origin: origin.origin,
    protocol: origin.protocol, path: origin.pathname, credentials: origin.username + origin.password,
    query: origin.search + origin.hash }));
} else if (target !== "@lpst/mercurial-database") throw new Error("Unexpected fixture command");
`, { mode: 0o755 });
      const { stdout } = await promisify(execFile)("/bin/bash", ["-e", "-o", "pipefail", "-c", instruction!.slice(4)], {
        cwd: appRoot, encoding: "utf8", timeout: 5_000,
        env: { NODE_ENV: "test", PATH: `${directory}:${path.dirname(process.execPath)}` },
      });
      expect(JSON.parse(stdout)).toEqual({ skip: "true", origin: "https://mercurial.synthetic.example",
        protocol: "https:", path: "/", credentials: "", query: "" });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
