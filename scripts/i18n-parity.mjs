// Enforces FR/EN key parity across the base catalogs (messages/{fr,en}.json) and
// every per-namespace file (messages/{fr,en}/<ns>.json). Run before deploy:
//   node scripts/i18n-parity.mjs
import fs from "node:fs";
import path from "node:path";

let failed = false;
const fail = (msg) => {
  failed = true;
  console.error("✗ " + msg);
};

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

function keysOf(obj, prefix = "") {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) out.push(...keysOf(v, key));
    else out.push(key);
  }
  return out.sort();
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

let total = compare("base", read("messages/fr.json"), read("messages/en.json"));

for (const file of fs.readdirSync("messages/fr").filter((f) => f.endsWith(".json"))) {
  const enPath = path.join("messages/en", file);
  if (!fs.existsSync(enPath)) {
    fail(`namespace ${file} exists in fr but not en`);
    continue;
  }
  total += compare(file, read(path.join("messages/fr", file)), read(enPath));
}

if (failed) process.exit(1);
console.log(`✅ message keys in parity (${total} keys across base + namespaces)`);
