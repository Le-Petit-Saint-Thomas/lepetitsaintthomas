/** Generated in memory only. No private invoice, image or corpus fixture is checked in. */
export function syntheticPdf(lines: string[], scan = false): Buffer {
  const escape = (value: string) => value.replace(/[()\\]/g, " ");
  const stream = scan ? "q 300 0 0 300 60 400 cm /Im1 Do Q" : `BT /F1 11 Tf 40 760 Td 16 TL ${lines.map((line) => `(${escape(line)}) Tj T*`).join("\n")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << ${scan ? "/XObject << /Im1 5 0 R >>" : "/Font << /F1 5 0 R >>"} >> >>`,
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    scan ? "<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 4 >>\nstream\n\x00\xff\xff\x00\nendstream" : "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

export function syntheticInvoice(reference = "TEST-001", line = "Farine | 2 | 1 kg | kg | 6,00 | 12,00"): Buffer {
  return syntheticPdf([
    "Fournisseur: Fournisseur Synthetique", `Facture: ${reference}`, "Date: 18/09/2026",
    line, "Total HT: 12,00", "TVA: 0,00", "Total TTC: 12,00",
  ]);
}

/** Invented 32x32 diagonal quadrants, encoded as a CCITT Group 4 fax scan.
 * The raw strip was generated from a monochrome TIFF; no corpus pixels are used. */
export function syntheticFaxPdf(): Buffer {
  const fax = Buffer.from("NQL/////k1Bf///////wAQAQ", "base64").toString("latin1");
  const stream = "q 300 0 0 300 60 400 cm /Im1 Do Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width 32 /Height 32 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns 32 /Rows 32 /BlackIs1 true >> /Length ${Buffer.byteLength(fax, "latin1")} >>\nstream\n${fax}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return Buffer.from(pdf + `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`, "latin1");
}
