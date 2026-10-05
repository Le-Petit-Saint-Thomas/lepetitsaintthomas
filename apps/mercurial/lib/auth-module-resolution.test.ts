import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requireFromApp = createRequire(path.join(appRoot, "package.json"));

describe("résolution des modules utilisés à la connexion", () => {
  test("résout les sous-chemins @lpst/mercurial-auth utilisés à la connexion", () => {
    expect(requireFromApp.resolve("@lpst/mercurial-auth/client")).toMatch(/client\.ts$/);
    expect(requireFromApp.resolve("@lpst/mercurial-auth/server")).toMatch(/server\.ts$/);
    expect(requireFromApp.resolve("@lpst/mercurial-auth/policy")).toMatch(/policy\.ts$/);
  });

  test("résout les dépendances du layout et du bouton de connexion", () => {
    expect(requireFromApp.resolve("geist/font/sans")).toBeTruthy();
    expect(requireFromApp.resolve("geist/font/mono")).toBeTruthy();
    expect(requireFromApp.resolve("lucide-react")).toBeTruthy();
    expect(requireFromApp.resolve("@lpst/mercurial-database")).toBeTruthy();
  });
});
