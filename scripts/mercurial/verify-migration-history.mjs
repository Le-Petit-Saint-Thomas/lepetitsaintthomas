import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const migrations = resolve("libs/mercurial/database/prisma/migrations");
const historical = JSON.parse(readFileSync("scripts/mercurial/historical-migrations.json", "utf8"));
const checksum = name => createHash("sha256").update(readFileSync(resolve(migrations, name, "migration.sql"))).digest("hex");
for (const [name, hash] of Object.entries(historical)) assert.equal(checksum(name), hash, `Applied migration changed: ${name}`);
// Keep the genuine eight-migration upgrade fixture; pin the applied cleanup separately.
assert.equal(checksum('20261006000000_canonical_schema'), 'aa36c871b6207a54fc71d579ca2fadf16df6d3132a38a03440ee51f98a92947b', 'Applied canonical migration changed');
assert.equal(checksum('20261010000000_codex_mailboxes'), 'c8ec8e9a14cdc0d903188ea28b40cae24d85c9390dabcae4297baa34730bb047', 'Applied Codex mailbox migration changed');
const [mode, destination, previous] = process.argv.slice(2);
if (mode === "prepare" || mode === "prepare-codex") {
  mkdirSync(resolve(destination, "migrations"), { recursive: true });
  const names = Object.keys(historical);
  if (mode === "prepare-codex") names.push('20261006000000_canonical_schema', '20261010000000_codex_mailboxes');
  for (const name of names) cpSync(resolve(migrations, name), resolve(destination, "migrations", name), { recursive: true });
  cpSync(resolve(migrations, "migration_lock.toml"), resolve(destination, "migrations/migration_lock.toml"));
  const config = { schema: resolve("libs/mercurial/database/prisma/schema.prisma"), migrations: { path: resolve(destination, "migrations") } };
  writeFileSync(resolve(destination, "prisma.config.mjs"), `export default { ...${JSON.stringify(config)}, datasource: { url: process.env.DATABASE_URL } };\n`);
} else if (mode === "verify") {
  const entries = JSON.parse(readFileSync(destination, "utf8"));
  const names = readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  assert.deepEqual(entries.map(entry => entry.migration_name).sort(), names);
  for (const entry of entries) {
    assert.equal(entry.checksum, checksum(entry.migration_name));
    assert.ok(entry.finished_at);
    assert.equal(entry.rolled_back_at, null);
    assert.equal(entry.applied_steps_count, 1);
  }
  const before = JSON.parse(readFileSync(previous, "utf8"));
  for (const entry of before) assert.deepEqual(entries.find(current => current.migration_name === entry.migration_name), entry, "Existing migration ledger changed");
} else {
  throw new Error("Expected prepare, prepare-codex or verify");
}
