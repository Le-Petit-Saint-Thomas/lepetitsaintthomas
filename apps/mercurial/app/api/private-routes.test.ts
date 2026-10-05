import { describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));

import { GET as getLedger } from "./ledger/route";
import { GET as getExport } from "./export/route";
import { POST as upload } from "./import/upload/route";
import { POST as retryDocument } from "./documents/[id]/retry/route";

describe("protection des APIs privées", () => {
  test("refuse les lectures et exports sans session", async () => {
    getSession.mockResolvedValue(null);

    const ledgerResponse = await getLedger();
    const exportResponse = await getExport(
      new Request("http://localhost:3000/api/export?kind=inventory")
    );

    expect(ledgerResponse.status).toBe(401);
    expect(exportResponse.status).toBe(401);
  });

  test("refuse aussi les imports et les relances sans session", async () => {
    getSession.mockResolvedValue(null);
    const uploadResponse = await upload(
      new Request("http://localhost:3000/api/import/upload", {
        method: "POST",
        body: new FormData(),
      })
    );
    const retryResponse = await retryDocument(new Request("http://localhost:3000/api/documents/doc-1/retry", { method: "POST" }), {
      params: Promise.resolve({ id: "doc-1" }),
    });
    expect(uploadResponse.status).toBe(401);
    expect(retryResponse.status).toBe(401);
  });
});
