// Fails if messages/fr.json and messages/en.json have different key sets.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const fail = (m) => {
  console.error("❌ " + m);
  process.exitCode = 1;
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

const fr = JSON.parse(fs.readFileSync(path.join(ROOT, "messages/fr.json"), "utf8"));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, "messages/en.json"), "utf8"));
const fk = keysOf(fr);
const ek = keysOf(en);
const missingEn = fk.filter((k) => !ek.includes(k));
const missingFr = ek.filter((k) => !fk.includes(k));
if (missingEn.length) fail(`Keys in fr.json missing from en.json: ${missingEn.join(", ")}`);
if (missingFr.length) fail(`Keys in en.json missing from fr.json: ${missingFr.join(", ")}`);
if (!process.exitCode) console.log(`✅ message keys in parity (${fk.length} keys)`);
