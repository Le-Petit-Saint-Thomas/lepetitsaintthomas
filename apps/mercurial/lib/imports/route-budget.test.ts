import { expect, it, vi } from "vitest";
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));
import { importProcessingMode } from "./route-budget";
it.each(["", "?processing=auto", "?processing=deferred"])("queues HTTP requests for Codex: %s", query => {
  expect(importProcessingMode(new Request("https://mercurial.test/" + query))).toBe("deferred");
});
it.each(["?processing=invalid", "?processing=", "?processing=auto&processing=deferred"])("rejects malformed processing before enqueue: %s", query => {
  expect(() => importProcessingMode(new Request("https://mercurial.test/" + query))).toThrow();
});
