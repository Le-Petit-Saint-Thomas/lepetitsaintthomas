import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { syntheticFaxPdf, syntheticInvoice, syntheticPdf } from "../testing/synthetic-pdf";
import { hasVisibleInk } from "../testing/rendered-text";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { PDF_LIMITS, layoutText, readPdf, renderPdfPage, renderPdfPageJpeg } from "./pdf";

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

type PositionedText = { str: string; x: number; y: number; width: number; height: number; scale?: number };

/** Independent synthetic positions: the description crosses the headings' midpoint, but ends before the own quantity. */
function financialTable(): { header: PositionedText[]; row: PositionedText[] } {
  return {
    header: [
      { str: "Code", x: 35, y: 760, width: 24, height: 10 },
      { str: "Description", x: 215, y: 760, width: 60, height: 10 },
      { str: "Qté", x: 480, y: 760, width: 18, height: 10 },
      { str: "P.U. HT", x: 545, y: 760, width: 35, height: 10 },
      { str: "Montant HT", x: 620, y: 760, width: 54, height: 10 },
      { str: "TVA", x: 705, y: 760, width: 20, height: 10 },
      { str: "%Rem", x: 755, y: 760, width: 32, height: 10 },
    ],
    row: [
      { str: "SYNT-47", x: 25, y: 730, width: 43, height: 10 },
      { str: "Produit synthetique de demonstration avec une description volontairement longue", x: 90, y: 730, width: 355, height: 9, scale: 110 },
      { str: "7,000", x: 486, y: 730, width: 25, height: 10 },
      { str: "2,43", x: 568, y: 730, width: 20, height: 10 },
      { str: "17,01", x: 644, y: 730, width: 25, height: 10 },
      { str: "9,75", x: 716, y: 730, width: 20, height: 10 },
    ],
  };
}

/** Real positioned PDF.js input, generated entirely from invented labels and values. */
function positionedPdf(items: PositionedText[], width = 850, height = 800): Buffer {
  const escape = (value: string) => value.replace(/([()\\])/g, "\\$1");
  const stream = items.map(item => `BT /F1 ${item.height} Tf ${item.scale ?? 100} Tz ${item.x} ${item.y} Td (${escape(item.str)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

/** Invented deterministic scan: every page retains the full RGB raster. */
function rasterScanPdf(pages: number, noisyRows: number, width = 900, height = 1200): Buffer {
  const raster = Buffer.alloc(width * height * 3, 255);
  let seed = 42;
  for (let index = 0; index < width * noisyRows * 3; index++) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    raster[index] = seed & 255;
  }
  const compressed = deflateSync(raster);
  const pointWidth = width / 1.5, pointHeight = height / 1.5;
  const stream = Buffer.from(`q ${pointWidth} 0 0 ${pointHeight} 0 0 cm /Im0 Do Q\n`);
  const content = pages + 3, image = pages + 4;
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from(`<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, index) => `${index + 3} 0 R`).join(" ")}] /Count ${pages} >>`),
    ...Array.from({ length: pages }, () => Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pointWidth} ${pointHeight}] /Contents ${content} 0 R /Resources << /XObject << /Im0 ${image} 0 R >> >> >>`)),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from("endstream")]),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`), compressed, Buffer.from("\nendstream")]),
  ];
  const chunks = [Buffer.from("%PDF-1.4\n")], offsets: number[] = [];
  let length = chunks[0]!.length;
  for (const [index, object] of objects.entries()) {
    offsets.push(length);
    const chunk = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n")]);
    chunks.push(chunk); length += chunk.length;
  }
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

/** A valid stored ZIP with two complete invented PDFs, never a real attachment. */
function multiPdfZip(): Buffer {
  const files: Buffer[] = [], directory: Buffer[] = [];
  let offset = 0;
  for (const name of ["first.pdf", "second.pdf"]) {
    const label = Buffer.from(name), bytes = syntheticInvoice(name), checksum = crc32(bytes);
    const local = Buffer.alloc(30 + label.length), central = Buffer.alloc(46 + label.length);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(label.length, 26);
    label.copy(local, 30);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt32LE(checksum, 16); central.writeUInt32LE(bytes.length, 20); central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(label.length, 28); central.writeUInt32LE(offset, 42); label.copy(central, 46);
    files.push(local, bytes); directory.push(central); offset += local.length + bytes.length;
  }
  const directoryBytes = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10);
  end.writeUInt32LE(directoryBytes.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, directoryBytes, end]);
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
  it("preserves one empty final discount cell from a complete header and aligned numeric prefix", () => {
    const { header, row } = financialTable();
    expect(layoutText([...row].reverse().concat([...header].reverse())).split("\n")[1])
      .toBe("SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | ");
  });
  it("preserves one empty final tax cell only after an aligned quantity, HT rate and HT amount", () => {
    const { header, row } = financialTable();
    expect(layoutText([...header.slice(0, 6), ...row.slice(0, 5)]).split("\n")[1])
      .toBe("SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | ");
  });
  it("uses numeric heading spacing for a right-aligned amount beyond two small-font heights", () => {
    const { header, row } = financialTable();
    for (const item of [...header, ...row]) item.height = 8;
    row[4] = { ...row[4]!, x: 657, width: 20 };
    expect(layoutText([...header, ...row]).split("\n")[1])
      .toBe("SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | ");
  });
  it("uses the own quantity boundary for a short left-aligned description under a centred heading", () => {
    const { header, row } = financialTable();
    row[1] = { ...row[1]!, str: "Produit court", width: 60 };
    expect(layoutText([...header, ...row]).split("\n")[1]).toBe("SYNT-47 | Produit court | 7,000 | 2,43 | 17,01 | 9,75 | ");
  });
  it("keeps a short codeless description as context without reconstructing its missing code", () => {
    const { header, row } = financialTable();
    const codeless = row.slice(1).map((item, index) => ({ ...item, y: 744, ...(index === 0 ? { str: "Produit court", width: 60 } : {}) }));
    const full = row.map(item => ({ ...item, y: 726 }));
    expect(layoutText([...header, ...codeless, ...full]).split("\n").slice(1)).toEqual([
      "Produit court | 7,000 | 2,43 | 17,01 | 9,75",
      "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | ",
    ]);
  });
  it("keeps bounded wrapped-description context without filling an earlier missing code", () => {
    const { header, row } = financialTable();
    const codeless = row.slice(1).map(item => ({ ...item, y: 738 }));
    const continuation = { str: "Continuation de la description synthetique", x: 90, y: 724, width: 190, height: 9 };
    const complete = row.map(item => ({ ...item, y: 710 }));
    expect(layoutText([...header, ...codeless, continuation, ...complete]).split("\n").slice(1)).toEqual([
      "Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75",
      "Continuation de la description synthetique",
      "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | ",
    ]);
  });
  it("retains the same geometry-established empty tail in the real worker and its native layout", async () => {
    const { header, row } = financialTable();
    const bytes = positionedPdf([...header, ...row]);
    const [page] = await readPdf(bytes);
    const items = page!.nativeLayout!.items;
    const heading = items.find(item => item.str === "Description")!, quantityHeading = items.find(item => item.str === "Qté")!;
    const description = items.find(item => item.str.startsWith("Produit synthetique"))!, quantity = items.find(item => item.str === "7,000")!;
    const midpoint = (heading.transform[4] + heading.width / 2 + quantityHeading.transform[4] + quantityHeading.width / 2) / 2;
    expect(description.transform[4] + description.width).toBeGreaterThan(midpoint);
    expect(description.transform[4] + description.width).toBeLessThan(quantity.transform[4]);
    expect(page!.text.split("\n")[1])
      .toBe("SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | ");
    expect(layoutText(items.map(item => ({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: item.height })))).toBe(page!.text);
    expect(page!.nativeLayout!.sourceHash).toBe(createHash("sha256").update(bytes).digest("hex"));
  });
  it.each([
    [2, "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 2,43 | 17,01 | 9,75 | 8,0"],
    [3, "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 17,01 | 9,75 | 8,0"],
    [4, "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 9,75 | 8,0"],
    [5, "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 8,0"],
  ] as const)("leaves a missing intermediate column %i untouched when the discount is printed", (missing, expected) => {
    const { header, row } = financialTable();
    const discount = { str: "8,0", x: 774, y: 730, width: 14, height: 10 };
    expect(layoutText([...header, ...row.filter((_, index) => index !== missing), discount]).split("\n")[1]).toBe(expected);
  });
  it("preserves a printed discount without appending another column", () => {
    const { header, row } = financialTable();
    expect(layoutText([...header, ...row, { str: "8,0", x: 774, y: 730, width: 14, height: 10 }]).split("\n")[1])
      .toBe("SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75 | 8,0");
  });
  it.each(["unknown_heading", "ambiguous_tax_position", "nonnumeric_quantity", "table_interrupted", "large_vertical_gap"])("leaves the original text untouched for %s", (reason) => {
    const { header, row } = financialTable();
    const inserted: PositionedText[] = [];
    if (reason === "unknown_heading") header[4] = { ...header[4]!, str: "Montant TTC" };
    if (reason === "ambiguous_tax_position") row[5] = { ...row[5]!, x: 739 };
    if (reason === "nonnumeric_quantity") row[2] = { ...row[2]!, str: "inconnue" };
    if (reason === "table_interrupted") inserted.push({ str: "Mention hors tableau", x: 20, y: 745, width: 100, height: 10 });
    if (reason === "large_vertical_gap") for (const item of row) item.y = 400;
    const last = layoutText([...header, ...inserted, ...row]).split("\n").at(-1)!;
    expect(last).toBe(reason === "nonnumeric_quantity"
      ? "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | inconnue | 2,43 | 17,01 | 9,75"
      : "SYNT-47 | Produit synthetique de demonstration avec une description volontairement longue | 7,000 | 2,43 | 17,01 | 9,75");
  });
  it("does not classify an embedded member of a multi-PDF ZIP as the complete original PDF", async () => {
    const bytes = multiPdfZip(), original = Buffer.from(bytes);
    await expect(readPdf(bytes)).rejects.toMatchObject({ code: "corrupt_pdf", retry: "never" });
    await expect(renderPdfPage(bytes, 1)).rejects.toMatchObject({ code: "corrupt_pdf", retry: "never" });
    expect(bytes).toEqual(original);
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
  it("reads a complete PDF after a short text preamble and binds native evidence to the unchanged original", async () => {
    const bytes = Buffer.concat([Buffer.from("<br />Synthetic server notice<br />\n"), syntheticInvoice()]);
    const original = Buffer.from(bytes);
    const pages = await readPdf(bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toContain("Farine");
    expect(pages[0]!.nativeLayout?.sourceHash).toBe(createHash("sha256").update(original).digest("hex"));
    expect(await hasVisibleInk(await renderPdfPage(bytes, 1))).toBe(true);
    expect(bytes).toEqual(original);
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

  it.each(["read", "PNG", "JPEG"] as const)("retains the actual CCITT fax pixels in the %s view", async (mode) => {
    const bytes = syntheticFaxPdf();
    const pages = await readPdf(bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.text).toBe("");
    const uri = mode === "read" ? pages[0]!.image
      : mode === "PNG" ? await renderPdfPage(bytes, 1) : await renderPdfPageJpeg(bytes, 1);
    expect(uri).toBeTruthy();
    if (!uri) throw new Error("A readable fax scan must retain its page image");
    expect(await hasVisibleInk(uri)).toBe(true);
    const image = await loadImage(Buffer.from(uri.split(",")[1]!, "base64"));
    const canvas = createCanvas(image.width, image.height), context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    // The PDF paints a 300x300 raster at (60,400) on its 600x800 page.
    // Sample each quadrant away from edges, retaining polarity and placement.
    const sample = (x: number, y: number) => context.getImageData(
      Math.round(x * image.width / 600), Math.round(y * image.height / 800), 1, 1,
    ).data;
    for (const [x, y, black] of [[135, 175, true], [285, 175, false], [135, 325, false], [285, 325, true]] as const) {
      const pixel = sample(x, y);
      expect(pixel[3]).toBeGreaterThan(240);
      expect(pixel[0]! < 40).toBe(black);
      expect(pixel[1]! < 40).toBe(black);
      expect(pixel[2]! < 40).toBe(black);
    }
  });
  it("gives small legal text more PNG detail while retaining the bounded screening JPEG", async () => {
    const bytes = positionedPdf([{ str: "SIRET 11111111100000 TVA FR00111111111", x: 40, y: 30, width: 150, height: 6 }], 600, 800);
    const original = Buffer.from(bytes);
    const png = await renderPdfPage(bytes, 1), jpeg = await renderPdfPageJpeg(bytes, 1);
    const pngImage = await loadImage(Buffer.from(png.split(",")[1]!, "base64"));
    const jpegImage = await loadImage(Buffer.from(jpeg.split(",")[1]!, "base64"));
    expect(pngImage.width).toBeGreaterThanOrEqual(1400);
    expect(pngImage.height).toBeGreaterThanOrEqual(1900);
    expect(pngImage.width / pngImage.height).toBe(600 / 800);
    expect(jpegImage.width).toBe(900);
    expect(jpegImage.height).toBe(1200);
    expect(await hasVisibleInk(png)).toBe(true);
    expect(await hasVisibleInk(jpeg)).toBe(true);
    expect(bytes).toEqual(original);
  });
  it("retains complete accepted large pages at the existing resolution", async () => {
    const bytes = positionedPdf([{ str: "Page synthetique", x: 40, y: 30, width: 120, height: 12 }], 1600, 1300);
    const png = await renderPdfPage(bytes, 1), jpeg = await renderPdfPageJpeg(bytes, 1);
    const pngImage = await loadImage(Buffer.from(png.split(",")[1]!, "base64"));
    const jpegImage = await loadImage(Buffer.from(jpeg.split(",")[1]!, "base64"));
    expect(pngImage.width).toBe(2400);
    expect(pngImage.height).toBe(1950);
    expect(pngImage.width * pngImage.height).toBeLessThanOrEqual(10_000_000);
    expect([jpegImage.width, jpegImage.height]).toEqual([pngImage.width, pngImage.height]);
    expect(await hasVisibleInk(png)).toBe(true);
  });
  it("retains the ten-million-pixel cap when the existing resolution also exceeds it", async () => {
    const bytes = positionedPdf([{ str: "Page synthetique", x: 40, y: 30, width: 120, height: 12 }], 2000, 2400);
    await expect(renderPdfPage(bytes, 1)).rejects.toMatchObject({ code: "limit", retry: "never" });
    await expect(renderPdfPageJpeg(bytes, 1)).rejects.toMatchObject({ code: "limit", retry: "never" });
  });
  it("retains a full scan whose detailed PNG exceeds the per-page byte cap", async () => {
    const bytes = rasterScanPdf(1, 1200), original = Buffer.from(bytes);
    const png = await renderPdfPage(bytes, 1), image = await loadImage(Buffer.from(png.split(",")[1]!, "base64"));
    expect([image.width, image.height]).toEqual([900, 1200]);
    expect(Buffer.from(png.split(",")[1]!, "base64").length).toBeLessThanOrEqual(PDF_LIMITS.imageBytes);
    const pages = await readPdf(bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.image).toBe(png);
    expect(pages[0]!.text).toBe("");
    expect(pages[0]!.nativeLayout).toBeUndefined();
    expect(await hasVisibleInk(png)).toBe(true);
    expect(bytes).toEqual(original);
  }, 60_000);
  it("retains every scan page by returning to the existing aggregate image budget", async () => {
    const bytes = rasterScanPdf(16, 400), original = Buffer.from(bytes);
    const pages = await readPdf(bytes);
    expect(pages.map(page => page.page)).toEqual(Array.from({ length: 16 }, (_, index) => index + 1));
    let total = 0;
    for (const page of pages) {
      expect(page.image).toMatch(/^data:image\/png;base64,/);
      const image = await loadImage(Buffer.from(page.image!.split(",")[1]!, "base64"));
      expect([image.width, image.height]).toEqual([900, 1200]);
      total += Math.floor(page.image!.length * 0.75);
      expect(page.text).toBe("");
      expect(page.nativeLayout).toBeUndefined();
    }
    expect(total).toBeLessThanOrEqual(PDF_LIMITS.totalImageBytes);
    expect(bytes).toEqual(original);
  }, 60_000);
  it("retains the per-page byte cap when the existing resolution also exceeds it", async () => {
    await expect(renderPdfPage(rasterScanPdf(1, 1600, 1200, 1600), 1))
      .rejects.toMatchObject({ code: "limit", retry: "never" });
  });
  it("retains the aggregate cap when all full pages at the existing resolution exceed it", async () => {
    await expect(readPdf(rasterScanPdf(16, 450))).rejects.toMatchObject({ code: "limit", retry: "never" });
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
