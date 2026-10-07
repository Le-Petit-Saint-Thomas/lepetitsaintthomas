import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { syntheticInvoice, syntheticPdf } from "../testing/synthetic-pdf";
import { hasVisibleInk } from "../testing/rendered-text";
import { loadImage } from "@napi-rs/canvas";
import { layoutText, readPdf, renderPdfPage, renderPdfPageJpeg } from "./pdf";

function hybridPdf(): Buffer {
  const stream = "BT /F1 11 Tf 40 760 Td (FACTURE FOURNISSEUR REFERENCE ABC-123 DU 18 SEPTEMBRE 2026 DESTINATAIRE RESTAURANT TEST) Tj ET\n40 400 200 200 re f\nq 300 0 0 300 60 400 cm /Im1 Do Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 4 >>\nstream\n\x00\xff\xff\x00\nendstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startxref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 7\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 7 /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

/** A real PDF.js text path: the font's ToUnicode map, not a mocked worker. */
function unicodeMappedPdf(encodedText: string, mappings: Record<string, string>): Buffer {
  const content = `BT /F1 11 Tf 40 760 Td (${encodedText}) Tj ET`;
  const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n${Object.keys(mappings).length} beginbfchar\n${Object.entries(mappings).map(([from, to]) => `<${from}> <${to}>`).join("\n")}\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >>",
    `<< /Length ${Buffer.byteLength(cmap, "latin1")} >>\nstream\n${cmap}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startxref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 7\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 7 /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

/** Distinct native pages exercise PDF.js' complete document count. */
function completeNativePdf(count: number): Buffer {
  const stream = "BT /F1 11 Tf 40 760 Td (DOCUMENT SYNTHETIQUE COMPLET POUR LE CONTROLE DES LIMITES DE PAGES ET DU TEXTE NATIF) Tj ET";
  const contents = count + 3, font = count + 4;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${Array.from({ length: count }, (_, index) => `${index + 3} 0 R`).join(" ")}] /Count ${count} >>`,
    ...Array.from({ length: count }, () => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents ${contents} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`),
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startxref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

describe("Mercurial PDF reader", () => {
  it.each([5, 10, 16])("reads every native page of a complete %i-page PDF", async (count) => {
    const pages = await readPdf(completeNativePdf(count));
    expect(pages.map(page => page.page)).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(pages.every(page => page.text.includes("DOCUMENT SYNTHETIQUE COMPLET"))).toBe(true);
  });
  it("makes a complete twenty-page PDF a permanent visible page-limit failure", async () => {
    await expect(readPdf(completeNativePdf(20))).rejects.toMatchObject({ code: "limit", retry: "never" });
  });
  it("kills a PDF worker when the caller aborts reading", async () => {
    const caller = new AbortController();
    const work = readPdf(syntheticInvoice(), caller.signal);
    caller.abort();
    await expect(work).rejects.toMatchObject({ code: "timeout" });
  });
  it("kills a PDF worker when the caller aborts rendering", async () => {
    const caller = new AbortController();
    const work = renderPdfPage(syntheticPdf([], true), 1, caller.signal);
    caller.abort();
    await expect(work).rejects.toMatchObject({ code: "timeout" });
  });
  it("preserves printed column separation independently of PDF text item order", () => {
    expect(layoutText([
      { str: "15,00", x: 480, y: 700, width: 25, height: 10 },
      { str: "Thé vert", x: 40, y: 700, width: 40, height: 10 },
      { str: "2", x: 320, y: 700, width: 5, height: 10 },
    ])).toBe("Thé vert | 2 | 15,00");
  });
  it("extracts native text with the official PDF.js module", async () => {
    const bytes = syntheticInvoice();
    const pages = await readPdf(bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toContain("Farine");
    expect(pages[0]!.nativeLayout?.sourceHash).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(pages[0]!.nativeLayout?.items.length).toBeGreaterThan(0);
    expect(pages[0]!.nativeLayout?.items[0]?.id).toMatch(/:1:0$/);
  });
  it("keeps French billing labels intact in generated qualification PDFs", async () => {
    const pages = await readPdf(syntheticPdf(["Facturé à : Restaurant Démonstration", "Quantité : 2 kg"]));
    expect(pages[0]!.text).toContain("Facturé à : Restaurant Démonstration");
    expect(pages[0]!.text).toContain("Quantité : 2 kg");
  });
  it("renders an image-only scan to PNG for visual extraction", async () => {
    const pages = await readPdf(syntheticPdf([], true));
    expect(pages[0]!.image).toMatch(/^data:image\/png;base64,/);
    expect(Buffer.from(pages[0]!.image!.split(",")[1]!, "base64").subarray(0, 8).toString("hex"))
      .toBe("89504e470d0a1a0a");
  });
  it("renders visible glyphs from a PDF using an unembedded standard font", async () => {
    expect(await hasVisibleInk(await renderPdfPage(syntheticInvoice(), 1))).toBe(true);
  });
  it("renders complete JPEG pages with visible text for Clef", async () => {
    const jpeg = await renderPdfPageJpeg(syntheticInvoice(), 1);
    expect(jpeg).toMatch(/^data:image\/jpeg;base64,/);
    const bytes = Buffer.from(jpeg.split(",")[1]!, "base64");
    expect(bytes.subarray(0, 2).toString("hex")).toBe("ffd8");
    const image = await loadImage(bytes);
    expect(image.width * image.height).toBeGreaterThan(100_000);
    expect(await hasVisibleInk(jpeg)).toBe(true);
  });
  it("cancels JPEG rendering and rejects nonexistent PDF pages", async () => {
    const caller = new AbortController();
    const work = renderPdfPageJpeg(syntheticInvoice(), 1, caller.signal);
    caller.abort();
    await expect(work).rejects.toMatchObject({ code: "timeout" });
    await expect(renderPdfPageJpeg(syntheticInvoice(), 2)).rejects.toMatchObject({ code: "corrupt_pdf" });
  });
  it("renders raster and vector body with a long native header", async () => {
    const pages = await readPdf(hybridPdf());
    expect(pages[0]?.text.length).toBeGreaterThan(60);
    expect(pages[0]?.image).toMatch(/^data:image\/png;base64,/);
  });
  it("uses a rendered page without native provenance when PDF Unicode maps text to NUL", async () => {
    const pages = await readPdf(unicodeMappedPdf("B".repeat(40) + "A" + "B".repeat(40), { "41": "0000", "42": "0042" }));
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toBe("");
    expect(pages[0]!.nativeLayout).toBeUndefined();
    expect(pages[0]!.image).toMatch(/^data:image\/png;base64,/);
    expect(await hasVisibleInk(pages[0]!.image!)).toBe(true);
  });
  it("preserves valid accented and surrogate-pair native text exactly", async () => {
    const pages = await readPdf(unicodeMappedPdf("B".repeat(32) + "C" + "D".repeat(35),
      { "42": "00E9", "43": "D83DDE00", "44": "0044" }));
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toBe("é".repeat(32) + "😀" + "D".repeat(35));
    expect(pages[0]!.image).toBeNull();
  });
  it("classifies invalid PDF bytes as permanent corruption", async () => {
    await expect(readPdf(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ code: "corrupt_pdf", retry: "never" });
  });
  it("reads PDF after the process changes to the repository root", async () => {
    const current = process.cwd();
    try {
      process.chdir("../..");
      const pages = await readPdf(syntheticInvoice());
      expect(pages[0]?.text).toContain("Farine");
    } finally { process.chdir(current); }
  });
});
