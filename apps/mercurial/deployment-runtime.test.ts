import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const appRoot = path.dirname(fileURLToPath(import.meta.url));
const availableMajors = [24, 22, 20];

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(path.join(appRoot, file), "utf8")) as T;
}

function satisfiesMajor(range: string, major: number): boolean {
  return range.split("||").some((alternative) =>
    alternative.trim().split(/\s+/).every((token) => {
      const match = /^(>=|<=|>|<|=|\^|~)?\s*v?(\d+)(?:\.(?:\d+|x|\*))?(?:\.(?:\d+|x|\*))?$/i.exec(token);
      if (!match) return false;
      const target = Number(match[2]);
      switch (match[1] ?? "=") {
        case ">=": return major >= target;
        case ">": return major > target;
        case "<=": return major <= target;
        case "<": return major < target;
        default: return major === target;
      }
    })
  );
}

describe("Vercel runtime selection", () => {
  test("keeps functions on the Node.js runtime rather than Bun", async () => {
    const config = await readJson<Record<string, unknown>>("vercel.json");
    expect(config).not.toHaveProperty("bunVersion");
  });

  test("resolves engines#node to Node 22.x under Vercel's selection rule", async () => {
    const { engines } = await readJson<{ engines?: { node?: string } }>("package.json");
    expect(engines?.node).toBeTruthy();
    const resolved = availableMajors.find((major) => satisfiesMajor(engines!.node!, major));
    expect(resolved).toBe(22);
  });
});
