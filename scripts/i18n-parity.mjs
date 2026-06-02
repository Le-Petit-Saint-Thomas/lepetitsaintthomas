// Fails if any fr/en message file pair has different key sets.
// Checks the base catalog (messages/fr.json vs en.json) and every per-namespace
// file (messages/fr/<ns>.json vs messages/en/<ns>.json).
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
let failed = false;
const fail = (m) => {
  console.error("❌ " + m);
  failed = true;
};

function keysOf(obj, prefix = "") {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) out.push(...keysOf(v, key));
    else out.push(key);
  }
  return out.sort();
}

function read(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function compare(label, frObj, enObj) {
  const fk = keysOf(frObj);
  const ek = keysOf(enObj);
  const missingEn = fk.filter((k) => !ek.includes(k));
  const missingFr = ek.filter((k) => !fk.includes(k));
  if (missingEn.length) fail(`[${label}] keys in fr missing from en: ${missingEn.join(", ")}`);
  if (missingFr.length) fail(`[${label}] keys in en missing from fr: ${missingFr.join(", ")}`);
  return fk.length;
}

let total = compare("base", read(path.join(ROOT, "messages/fr.json")), read(path.join(ROOT, "messages/en.json")));

const nsDir = path.join(ROOT, "messages/fr");
for (const file of fs.readdirSync(nsDir).filter((f) => f.endsWith(".json"))) {
  const frPath = path.join(ROOT, "messages/fr", file);
  const enPath = path.join(ROOT, "messages/en", file);
  if (!fs.existsSync(enPath)) {
    fail(`namespace ${file} exists in fr but not en`);
    continue;
  }
  total += compare(file, read(frPath), read(enPath));
}

if (!failed) console.log(`✅ message keys in parity (${total} keys across base + namespaces)`);
process.exitCode = failed ? 1 : 0;
