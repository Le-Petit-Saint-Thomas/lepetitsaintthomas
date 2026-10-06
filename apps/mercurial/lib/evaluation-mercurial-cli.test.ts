import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

it("the operator CLI reaches the actual extractor and records a corrupt PDF without provider credentials", () => {
  const corpus = mkdtempSync(join(tmpdir(), "mercurial-cli-"));
  try {
    mkdirSync(join(corpus, "pdf"));
    const bytes = Buffer.from("synthetic corrupt document");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    writeFileSync(join(corpus, "pdf", `${sha256}.pdf`), bytes);
    const manifest = JSON.stringify({ version: 1, role: "synthetic-cli-test", documents: [{ id: "corrupt-test", sha256, invoices: [] }] });
    writeFileSync(join(corpus, "holdout-reference.json"), manifest);
    writeFileSync(join(corpus, "holdout-reference.sha256"), createHash("sha256").update(manifest).digest("hex"));
    const output = join(corpus, "report.json");
    const result = spawnSync(process.execPath, [
      "--conditions=react-server", "--import", "tsx", "scripts/evaluate-mercurial.ts",
      "--set", "holdout", "--corpus", corpus, "--buyer-name", "Restaurant synthétique", "--output", output,
    ], { cwd: process.cwd(), env: { ...process.env, OPENCODE_GO_API_KEY: "" }, encoding: "utf8", timeout: 10_000 });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    const report = JSON.parse(readFileSync(output, "utf8"));
    expect(report.failures).toEqual([{ id: "corrupt-test", kind: "extractor_error" }]);
    expect(report.acceptanceFailures.length).toBeGreaterThan(0);
    expect(result.stdout).toContain("failures 1");
  } finally { rmSync(corpus, { recursive: true, force: true }); }
});

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

describe('evaluation command', () => {
  it('requires a separate raw reference for the identity-corrected initial set before loading providers', () => {
    const root = mkdtempSync(join(tmpdir(), 'corrected-mercurial-')); roots.push(root);
    mkdirSync(join(root, 'pdf'));
    const bytes = Buffer.from('%PDF-1.4 synthetic\n');
    const hash = createHash('sha256').update(bytes).digest('hex');
    writeFileSync(join(root, 'pdf', `${hash}.pdf`), bytes);
    const manifest = JSON.stringify({ version: 1, role: 'identity-corrected-initial', documents: [{ id: 'synthetic', sha256: hash, invoices: [{ number: null, classification: 'excluded', lines: [] }] }] });
    writeFileSync(join(root, 'initial-reference.json'), manifest);
    writeFileSync(join(root, 'initial-reference.sha256'), `${createHash('sha256').update(manifest).digest('hex')}  initial-reference.json\n`);
    const result = spawnSync(process.execPath, ['--conditions=react-server', '--import', 'tsx', resolve('scripts/evaluate-mercurial.ts'), '--set', 'initial', '--corpus', root, '--buyer-name', 'Restaurant synthétique'], { cwd: resolve('.'), encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/raw reference required/i);
  });
});
