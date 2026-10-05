import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { parseMbox, sniffAttachment } from "./mbox";

let scratch: string | undefined;

afterEach(async () => {
  if (scratch) await rm(scratch, { recursive: true, force: true });
  scratch = undefined;
});

describe("lecture mbox déterministe", () => {
  test("sniffe les pièces par magic bytes, indépendamment du MIME", () => {
    expect(sniffAttachment(Buffer.from("%PDF-1.7\n"))).toBe("pdf");
    expect(sniffAttachment(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(sniffAttachment(Buffer.from("PK\u0003\u0004"))).toBe("zip");
  });

  test("convertit le HTML sans l'exécuter et conserve les non-PDF comme métadonnées", async () => {
    scratch = await mkdtemp(path.join(os.tmpdir(), "invoice-mbox-test-"));
    const filePath = path.join(scratch, "mbox");
    const raw = [
      "From sender@example.test Sat Sep 19 10:00:00 2026",
      "Message-ID: <one@example.test>",
      "Date: Sat, 19 Sep 2026 10:00:00 +0000",
      "Subject: Synthetic invoice",
      "From: Supplier <supplier@example.test>",
      "Content-Type: multipart/mixed; boundary=fixture",
      "",
      "--fixture",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<html><script>alert('ignore')</script><table><tr><td>Farine</td><td>12,50 €</td></tr></table></html>",
      "--fixture",
      "Content-Type: application/octet-stream; name=invoice.pdf",
      "Content-Disposition: attachment; filename=invoice.pdf",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from("%PDF-synthetic").toString("base64"),
      "--fixture",
      "Content-Type: application/octet-stream; name=prices.xlsx",
      "Content-Disposition: attachment; filename=prices.xlsx",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from("PK\u0003\u0004").toString("base64"),
      "--fixture--",
      "",
      "From second@example.test Sun Sep 20 10:00:00 2026",
      "Broken-Header",
      "\n",
    ].join("\n");
    await writeFile(filePath, raw, "utf8");

    const messages = [];
    for await (const message of parseMbox(filePath)) messages.push(message);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ hasHtml: true, pricedRowCount: 1, attachments: [{ sniffedType: "pdf" }], nonPdfAttachments: [{ sniffedType: "zip" }] });
    expect(messages[0]?.bodyText).toContain("Farine");
    expect(messages[0]?.bodyText).not.toContain("alert");
    expect(messages[1]?.parseError).toContain("En-têtes");
  });

  test("n'abandonne pas toute la boîte lorsqu'un message MIME est invalide", async () => {
    scratch = await mkdtemp(path.join(os.tmpdir(), "invoice-mbox-test-"));
    const filePath = path.join(scratch, "mbox");
    await writeFile(filePath, [
      "From first@example.test Sat Sep 19 10:00:00 2026",
      "Message-ID: <one@example.test>",
      "Date: Sat, 19 Sep 2026 10:00:00 +0000",
      "Content-Type: text/plain",
      "",
      "ok",
      "From body text that is not an mbox delimiter",
      "From second@example.test Sun Sep 20 10:00:00 2026",
      "Content-Type: multipart/mixed; boundary=missing",
      "",
      "not closed",
    ].join("\n"), "utf8");

    const messages = [];
    for await (const message of parseMbox(filePath)) messages.push(message);
    expect(messages).toHaveLength(2);
    expect(messages[0]?.messageId).toBe("<one@example.test>");
    expect(messages[0]?.bodyText).toContain("From body text that is not an mbox delimiter");
  });
});
