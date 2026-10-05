import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { javascriptPdfText } from "./pdf";

function syntheticTextPdf(message: string): Buffer {
  const safe = message.replace(/[()\\]/g, " ");
  const stream = `BT /F1 12 Tf 72 120 Td (${safe}) Tj ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "latin1")} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];
  const chunks: string[] = ["%PDF-1.4"];
  const offsets = [0];
  let cursor = chunks[0].length + 1;
  for (const object of objects) {
    offsets.push(cursor);
    chunks.push(object);
    cursor += object.length + 1;
  }
  const xrefStart = cursor;
  const xrefLines = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (const offset of offsets.slice(1)) {
    xrefLines.push(`${offset.toString().padStart(10, "0")} 00000 n `);
  }
  chunks.push(xrefLines.join("\n"));
  chunks.push(`trailer << /Size ${objects.length + 1} /Root 1 0 R >>`);
  chunks.push(`startxref\n${xrefStart}\n%%EOF`);
  return Buffer.from(chunks.join("\n"), "latin1");
}

let storage: string | undefined;
const originalStorageRoot = process.env.INVOICE_TRACKER_STORAGE;

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  storage = undefined;
  if (originalStorageRoot === undefined) delete process.env.INVOICE_TRACKER_STORAGE;
  else process.env.INVOICE_TRACKER_STORAGE = originalStorageRoot;
});

describe("extraction PDF JavaScript", () => {
  test("lit une couche texte sans pdftotext", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-pdf-js-"));
    const pdfPath = path.join(storage, "facture.pdf");
    await writeFile(pdfPath, syntheticTextPdf("FACTURE SAS FERME EXEMPLE Farine T65"));
    const extracted = await javascriptPdfText(pdfPath);
    expect(extracted.error).toBeUndefined();
    expect(extracted.pages).toBe(1);
    expect(extracted.text).toMatch(/FACTURE/i);
    expect(extracted.text).toMatch(/FERME EXEMPLE/i);
  });

  test("interrompt le sous-processus d'extraction à l'échéance", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-pdf-deadline-"));
    const firstPath = path.join(storage, "slow.pdf");
    const secondPath = path.join(storage, "next.pdf");
    await writeFile(firstPath, syntheticTextPdf("FACTURE SAS FERME EXEMPLE Farine T65"));
    await writeFile(secondPath, syntheticTextPdf("FACTURE SAS FERME SUIVANTE Sucre"));
    const controller = new AbortController();

    const extraction = javascriptPdfText(firstPath, controller.signal);
    setTimeout(() => controller.abort(new Error("deadline extraction")), 10);

    await expect(extraction).rejects.toThrow("deadline extraction");
    await expect(javascriptPdfText(secondPath)).resolves.toMatchObject({ text: expect.stringMatching(/FERME SUIVANTE/i), pages: 1 });
  });
});
