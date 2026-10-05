import { describe, expect, test } from "vitest";
import { collectPdfParts, createGmailApi, decodeGmailData } from "./api";
import { GMAIL_READONLY_SCOPE } from "./config";

describe("client Gmail en lecture seule", () => {
  test("ne retient que les pièces PDF et parcourt les MIME imbriqués", () => {
    const parts = collectPdfParts({
      mimeType: "multipart/mixed",
      parts: [
        { partId: "1", mimeType: "text/plain", body: { data: "ignored" } },
        { partId: "2", mimeType: "application/pdf", filename: "invoice.pdf", body: { attachmentId: "attachment-1" } },
        { partId: "3", mimeType: "multipart/alternative", parts: [{ partId: "3.1", mimeType: "application/pdf", filename: "nested.pdf", body: { data: "JVBERi0=" } }] },
        { partId: "4", mimeType: "application/octet-stream", filename: "instructions.txt", body: { attachmentId: "ignore" } },
      ],
    });
    expect(parts.map((part) => part.partPath)).toEqual(["2", "3.1"]);
    expect(parts.map((part) => part.filename)).toEqual(["invoice.pdf", "nested.pdf"]);
  });

  test("avance par curseur et n'élargit pas la portée API", async () => {
    const urls: string[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      urls.push(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer synthetic-access");
      if (String(input).includes("/profile")) return Response.json({ emailAddress: "worker@lepetitsaintthomas.com", historyId: "42" });
      if (String(input).includes("/history")) return Response.json({ history: [{ id: "42", messagesAdded: [{ message: { id: "message-1" } }] }] });
      throw new Error("unexpected Gmail fixture request");
    }) as typeof fetch;
    const api = createGmailApi(fetcher);
    await api.getProfile("synthetic-access");
    await api.listHistory("synthetic-access", "41");
    expect(urls[0]).toContain("/profile");
    expect(urls[1]).toContain("historyTypes=messageAdded");
    expect(urls[1]).toContain("startHistoryId=41");
    expect(GMAIL_READONLY_SCOPE).toBe("https://www.googleapis.com/auth/gmail.readonly");
    expect(decodeGmailData("JVBERi0=").toString("ascii")).toBe("%PDF-");
  });
});
