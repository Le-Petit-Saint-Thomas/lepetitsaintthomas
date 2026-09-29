import { describe, expect, it, vi } from "vitest";
import { inferRolesWithDeepSeek } from "./role-provider";

const pages = [{ page: 1, text: "Facture SYN-001\nFournisseur synthétique | Client synthétique\n12 rue des Tests | 8 avenue des Nuages", image: "data:image/png;base64,AA==" }];
const options = { apiKey: "synthetic-test-key", documentId: "d1", invoices: [{ id: "i1", pages: [1] }], timeoutMs: 60_000 };

describe("compact role transport", () => {
  it("sends complete literal native reading order and its image with maximum thinking effort", async () => {
    let requestBody = "";
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      requestBody = String(init.body);
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }), { status: 200 });
    });
    expect(await inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(requestBody);
    expect(requestBody).not.toContain("synthetic-test-key");
    expect(body).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "enabled" }, reasoning_effort: "max", max_tokens: 8000 });
    expect(body).not.toHaveProperty("temperature");
    expect(body.messages[1].content.filter((part: { type: string }) => part.type === "image_url")).toHaveLength(1);
    const source = body.messages[1].content.find((part: { type: string; text?: string }) => part.type === "text" && part.text?.startsWith("NATIVE_SOURCE "));
    expect(JSON.parse(source.text.slice("NATIVE_SOURCE ".length))).toEqual({ page: 1, text: pages[0]!.text });
  });
  it.each(["", " ", "x".repeat(8193)])("rejects missing or oversized native text without truncation or a provider call", async text => {
    const fetch = vi.fn();
    await expect(inferRolesWithDeepSeek([{ ...pages[0]!, text }], "hash", { ...options, fetch }))
      .rejects.toMatchObject({ code: text.trim() ? "limit" : "invalid_response" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects a full native batch exceeding the document text budget", async () => {
    const fetch = vi.fn();
    const batch = Array.from({ length: 16 }, (_, index) => ({ ...pages[0]!, page: index + 1, text: "x".repeat(8192) }));
    await expect(inferRolesWithDeepSeek(batch, "hash", { ...options, invoices: [{ id: "i1", pages: batch.map(page => page.page) }], fetch }))
      .rejects.toMatchObject({ code: "limit" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("propagates refusal as suspension without another call", async () => {
    const fetch = vi.fn(async () => new Response("", { status: 429 }));
    await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch }))
      .rejects.toMatchObject({ code: "suspended" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
