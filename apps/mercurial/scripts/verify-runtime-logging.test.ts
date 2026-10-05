import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { verifyRuntimeLogging } from "./verify-runtime-logging";

let runtime: string | undefined;

afterEach(async () => {
  if (runtime) await rm(runtime, { recursive: true, force: true });
  runtime = undefined;
  vi.unstubAllEnvs();
});

async function server(source: string): Promise<string> {
  runtime = await mkdtemp(path.join(os.tmpdir(), "mercurial-runtime-check-"));
  await writeFile(path.join(runtime, "server.js"), source);
  return runtime;
}

describe("standalone verification diagnostics", () => {
  test("reports the real startup exception and exit status without synthetic credentials", async () => {
    const directory = await server(`
      console.error("Error: Cannot find module 'next/dist/server/lib/start-server'");
      console.error("code: 'MODULE_NOT_FOUND'");
      console.error("cookie=" + process.env.NEON_AUTH_COOKIE_SECRET);
      console.error("database=" + process.env.DATABASE_URL);
      console.error("postgresql://synthetic:password-canary@127.0.0.1:1/example");
      process.exitCode = 78;
    `);
    const failure = await verifyRuntimeLogging(directory).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain("Production server exited before readiness");
    expect(message).toContain("exit=78");
    expect(message).toContain("Cannot find module 'next/dist/server/lib/start-server'");
    expect(message).toContain("MODULE_NOT_FOUND");
    expect(message).toContain("cookie=[redacted]");
    expect(message).toContain("database=[redacted]");
    expect(message).toContain("postgresql://[redacted]@127.0.0.1:1/example");
    expect(message).not.toContain("synthetic-runtime-secret");
    expect(message).not.toContain("postgresql://synthetic:synthetic");
    expect(message).not.toContain("password-canary");
  });

  test("bounds noisy startup output while retaining its exception", async () => {
    const directory = await server(`
      process.stderr.write("noise".repeat(100_000) + "\\n");
      console.error("Error: Cannot find module 'standalone-missing-dependency'");
      process.exitCode = 1;
    `);
    const failure = await verifyRuntimeLogging(directory).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain("standalone-missing-dependency");
    expect(message.length).toBeLessThanOrEqual(8_500);
  });

  test("provides an explicit synthetic origin while keeping boundaries and correlated logs", async () => {
    vi.stubEnv("MERCURIAL_RUNTIME_PARENT_SECRET", "parent-credential-canary");
    const directory = await server(`
      const { createServer } = require("node:http");
      const { randomUUID } = require("node:crypto");
      if (process.env.MERCURIAL_RUNTIME_PARENT_SECRET) throw new Error("Inherited parent credentials");
      const origin = new URL(process.env.MERCURIAL_URL);
      if (origin.origin !== "https://mercurial.synthetic.example" || origin.pathname !== "/" ||
          origin.username || origin.password || origin.search || origin.hash) throw new Error("Invalid synthetic origin");
      createServer((request, response) => {
        if (request.url === "/sign-in") {
          response.writeHead(200).end("Synthetic sign-in");
          return;
        }
        const requestId = randomUUID();
        for (const event of ["http.request", "authorization.denied"]) {
          console.log(JSON.stringify({ schema: "operator-log-v1", event, requestId, status: 401, durationMs: 1 }));
        }
        response.writeHead(401, { "cache-control": "no-store", "x-request-id": requestId }).end();
      }).listen(Number(process.env.PORT), process.env.HOSTNAME);
    `);
    await expect(verifyRuntimeLogging(directory)).resolves.toBeUndefined();
  });
});
