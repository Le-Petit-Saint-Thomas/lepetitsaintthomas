import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";

/** Exercise the compiled proxy as well as routes; direct route tests bypass it. */
export async function verifyRuntimeLogging(runtimeDirectory: string): Promise<void> {
  const reservation = createServer();
  await new Promise<void>((resolve, reject) => { reservation.once("error", reject); reservation.listen(0, "127.0.0.1", resolve); });
  const address = reservation.address();
  assert(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.join(runtimeDirectory, "server.js")], {
    cwd: runtimeDirectory, stdio: ["ignore", "pipe", "pipe"],
    // Deliberately do not inherit provider credentials from the invoking shell.
    env: { PATH: process.env.PATH, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", NEXT_TELEMETRY_DISABLED: "1", SKIP_ENV_VALIDATION: "true",
      DATABASE_URL: "postgresql://synthetic:synthetic@127.0.0.1:1/invoice",
      NEON_AUTH_BASE_URL: "https://synthetic.neonauth.example/auth",
      NEON_AUTH_COOKIE_SECRET: "synthetic-runtime-secret-please-replace-1234567890",
      GOOGLE_CLIENT_ID: "synthetic-client", GOOGLE_CLIENT_SECRET: "synthetic-secret", AUTH_ALLOWED_DOMAIN: "lepetitsaintthomas.com",
      INVOICE_AI_PROVIDER: "opencode-go", OPENCODE_GO_API_KEY: "", DEEPSEEK_API_KEY: "", TYPESAFE_API_KEY: "", GMAIL_CRON_SECRET: "synthetic-cron-secret", CRON_SECRET: "", GMAIL_TOKEN_ENCRYPTION_KEY: "",
      R2_ACCOUNT_ID: "", R2_ENDPOINT: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", R2_BUCKET: "", BLOB_READ_WRITE_TOKEN: "",
    },
  });
  let output = "";
  let startupFailed = false;
  child.on("error", () => { startupFailed = true; });
  const collect = (chunk: Buffer) => { output = (output + chunk.toString()).slice(-2_000_000); };
  child.stdout.on("data", collect); child.stderr.on("data", collect);
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      assert(!startupFailed && child.exitCode === null && child.signalCode === null, "Production server exited before readiness");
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
