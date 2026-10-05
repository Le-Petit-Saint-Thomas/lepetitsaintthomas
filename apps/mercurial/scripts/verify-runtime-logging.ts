import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

function startupDiagnostics(output: string, environment: NodeJS.ProcessEnv): string {
  let safe = stripVTControlCharacters(output);
  for (const [name, value] of Object.entries(environment)) {
    if (value && /SECRET|KEY|TOKEN|DATABASE_URL/.test(name)) safe = safe.replaceAll(value, "[redacted]");
  }
  // Exceptions can contain connection strings even when they aren't the
  // configured DATABASE_URL. Never include their user/password component.
  return safe.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^/\s@]*@/gi, "$1[redacted]@").slice(-8_000);
}

/** Exercise the compiled proxy as well as routes; direct route tests bypass it. */
export async function verifyRuntimeLogging(runtimeDirectory: string): Promise<void> {
  const reservation = createServer();
  await new Promise<void>((resolve, reject) => { reservation.once("error", reject); reservation.listen(0, "127.0.0.1", resolve); });
  const address = reservation.address();
  assert(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  const origin = `http://127.0.0.1:${port}`;
  // Deliberately do not inherit provider credentials from the invoking shell.
  const environment: NodeJS.ProcessEnv = { PATH: process.env.PATH, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", NEXT_TELEMETRY_DISABLED: "1", SKIP_ENV_VALIDATION: "true",
      DATABASE_URL: "postgresql://synthetic:synthetic@127.0.0.1:1/invoice",
      NEON_AUTH_BASE_URL: "https://synthetic.neonauth.example/auth",
      NEON_AUTH_COOKIE_SECRET: "synthetic-runtime-secret-please-replace-1234567890",
      MERCURIAL_URL: "https://mercurial.synthetic.example",
      GOOGLE_CLIENT_ID: "synthetic-client", GOOGLE_CLIENT_SECRET: "synthetic-secret", AUTH_ALLOWED_DOMAIN: "lepetitsaintthomas.com",
      INVOICE_AI_PROVIDER: "opencode-go", OPENCODE_GO_API_KEY: "", DEEPSEEK_API_KEY: "", TYPESAFE_API_KEY: "", GMAIL_CRON_SECRET: "synthetic-cron-secret", CRON_SECRET: "", GMAIL_TOKEN_ENCRYPTION_KEY: "",
      R2_ACCOUNT_ID: "", R2_ENDPOINT: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", R2_BUCKET: "", BLOB_READ_WRITE_TOKEN: "",
    };
  const child = spawn(process.execPath, [path.join(runtimeDirectory, "server.js")], {
    cwd: runtimeDirectory, stdio: ["ignore", "pipe", "pipe"], env: environment,
  });
  let output = "";
  let spawnFailure: string | undefined;
  child.on("error", (error: NodeJS.ErrnoException) => { spawnFailure = error.code ?? "UNKNOWN"; });
  const collect = (chunk: Buffer) => { output = (output + chunk.toString()).slice(-2_000_000); };
  child.stdout.on("data", collect); child.stderr.on("data", collect);
  const closed = new Promise<void>((resolve) => { child.once("close", () => resolve()); });
  let ready = false;
  try {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      assert(!spawnFailure && child.exitCode === null && child.signalCode === null, "Production server exited before readiness");
      try { ready = (await fetch(`${origin}/sign-in`, { signal: AbortSignal.timeout(1000) })).status === 200; }
      catch { /* Startup can race the first probe. */ }
      if (ready) break;
      await delay(100);
    }
    assert(ready, "Production sign-in page must be reachable");
    const ids: string[] = [];
    for (const [route, method] of [
      ["/api/ledger", "GET"], ["/api/import/upload", "POST"], ["/api/documents/synthetic/original", "GET"], ["/api/cron/mailboxes", "GET"],
      ["/api/mercurial/documents", "GET"], ["/api/mercurial/documents", "POST"],
      ["/api/mercurial/documents/synthetic/original", "GET"], ["/api/mercurial/documents/synthetic/retry", "POST"],
      ["/api/mercurial/documents/synthetic/reassess", "POST"],
      ["/api/mercurial/mercuriale", "GET"], ["/api/mercurial/mercuriale/history", "GET"],
      ["/api/mercurial/inventories", "GET"], ["/api/mercurial/inventories", "POST"],
      ["/api/mercurial/inventories/synthetic", "GET"], ["/api/mercurial/inventories/synthetic", "PATCH"],
      ["/api/mercurial/inventories/synthetic/exports", "POST"], ["/api/mercurial/exports/synthetic", "GET"],
    ]) {
      const response = await fetch(origin + route, { method, signal: AbortSignal.timeout(3000) });
      assert.equal(response.status, 401, `${method} ${route} must deny unauthenticated requests`);
      assert(response.headers.get("cache-control")?.split(/,\s*/).includes("no-store"));
      const id = response.headers.get("x-request-id");
      assert(id && /^[0-9a-f-]{36}$/.test(id), `${route}: missing support reference`);
      ids.push(id);
    }
    await delay(100);
    const records = output.split("\n").flatMap((line) => {
      try { const record = JSON.parse(line); return record.schema === "operator-log-v1" ? [record] : []; }
      catch { return []; }
    });
    for (const id of ids) {
      const scoped = records.filter((record) => record.requestId === id);
      assert(scoped.some((r) => r.event === "http.request" && r.status === 401 && typeof r.durationMs === "number"), "Missing correlated HTTP outcome");
      assert(scoped.some((r) => r.event === "authorization.denied"), "Missing correlated denial");
    }
    assert.equal(new Set(ids).size, ids.length);
    assert(!JSON.stringify(records).includes("synthetic-cron-secret"));
    console.info(`Production runtime verified: sign-in reachable; ${ids.length} authenticated boundaries deny with correlated logs.`);
  } catch (error) {
    if (ready) throw error;
    // An exit event can precede the final stderr data. Give the pipe a bounded
    // chance to drain before reporting only this synthetic startup's output.
    await Promise.race([closed, delay(100)]);
    const message = error instanceof Error ? error.message : "Production startup verification failed";
    const diagnostic = startupDiagnostics(output, environment);
    throw new Error(`${message} (exit=${child.exitCode ?? "none"}, signal=${child.signalCode ?? "none"}, spawn=${spawnFailure ?? "none"})${diagnostic ? `\nStandalone startup diagnostics:\n${diagnostic}` : ""}`);
  } finally {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => child.kill("SIGKILL"), 5000);
        child.once("exit", () => { clearTimeout(timeout); resolve(); });
        child.kill("SIGTERM");
      });
    }
  }
}
