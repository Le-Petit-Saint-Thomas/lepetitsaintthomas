import { describe, expect, it, vi } from "vitest";
import { inferRolesWithDeepSeek } from "./role-provider";

const pages = [{ page: 1, text: "PRIVATE_NATIVE_TEXT", image: "data:image/png;base64,AA==" }];
const options = { apiKey: "synthetic-test-key", documentId: "d1", invoices: [{ id: "i1", pages: [1] }], timeoutMs: 60_000 };

describe("compact role transport", () => {
  it("sends only image/page locators with the fixed model and bounded output", async () => {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(JSON.stringify(body)).not.toContain("PRIVATE_NATIVE_TEXT");
      expect(JSON.stringify(body)).not.toContain("synthetic-test-key");
      expect(body).toMatchObject({ model: "deepseek-v4.1-flash", thinking: { type: "disabled" }, max_tokens: 8000 });
      expect(body.messages[1].content.filter((part: { type: string }) => part.type === "image_url")).toHaveLength(1);
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }), { status: 200 });
    });
    expect(await inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch })).toEqual({});
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("propagates refusal as suspension without another call", async () => {
    const fetch = vi.fn(async () => new Response("", { status: 429 }));
    await expect(inferRolesWithDeepSeek(pages, "hash", { ...options, fetch: fetch as unknown as typeof globalThis.fetch }))
      .rejects.toMatchObject({ code: "suspended" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
