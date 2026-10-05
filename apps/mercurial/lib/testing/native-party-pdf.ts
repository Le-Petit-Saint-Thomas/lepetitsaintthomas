/** Synthetic-only positioned invoice, read through the real PDF reader in tests. */
export type NativePartyPdfOptions = {
  replacements?: Record<string, string>;
  additions?: Array<{ text: string; x: number; y: number }>;
  glyphSize?: number;
  bodyGap?: number;
};

export function nativePartyPdf(options: NativePartyPdfOptions = {}): Buffer {
  const glyphSize = options.glyphSize ?? 10;
  const bodyGap = options.bodyGap ?? 14;
  const columns = [40, 245, 310, 370, 455, 535];
  const fields = [
    { text: "12 rue des Sources", x: 40, y: 790 },
    { text: "75002 Paris", x: 40, y: 776 },
    { text: "Telephone : 01 00 00 00 00", x: 40, y: 762 },
    { text: "Fax :", x: 40, y: 748 },
    { text: "Facture a :", x: 365, y: 790 },
    { text: "Restaurant Exemple", x: 365, y: 776 },
    { text: "9 rue des Jardins", x: 365, y: 762 },
    { text: "75001 Paris", x: 365, y: 748 },
    { text: "Facture SYN-2026-001", x: 40, y: 700 },
    { text: "Date facture : 01/09/2026", x: 40, y: 686 },
    { text: "FOURNISSEUR SYNTHETIQUE DES CHAMPS", x: 40, y: 672 },
    ...["Designation", "Quantite", "Unite", "Prix HT", "Montant HT", "TVA"].map((text, index) => ({ text, x: columns[index]!, y: 658 })),
    ...["Farine exemple", "2", "kg", "6,125", "12,25", "A"].map((text, index) => ({ text, x: columns[index]!, y: 658 - bodyGap })),
    ...["Pommes exemple", "1", "kg", "3,5", "3,50", "B"].map((text, index) => ({ text, x: columns[index]!, y: 658 - 2 * bodyGap })),
    { text: "Total HT", x: 370, y: 658 - 4 * bodyGap },
    { text: "15,75", x: 455, y: 658 - 4 * bodyGap },
    { text: "Banque : Banque Exemple", x: 40, y: 280 },
    { text: "IBAN : FR76 0000 0000 0000 0000 0000 000", x: 40, y: 266 },
    { text: "BIC : EXEMFRPPXXX", x: 40, y: 252 },
    { text: "SARL au capital de 10 000 EUR ; R.C.S. Paris 123 456 789 ; SIRET : 123 456 789 00012", x: 40, y: 180 },
    { text: "TVA : FR00123456789 ; APE : 4639B", x: 40, y: 166 },
    { text: "Paiement : virement ; Echeance : 30/09/2026", x: 40, y: 152 },
    { text: "Penalites de retard : 3 % ; Indemnite forfaitaire de recouvrement : 40 EUR", x: 40, y: 138 },
    { text: "Merci pour votre confiance", x: 40, y: 70 },
    { text: "Page 1/1", x: 520, y: 30 },
  ];
  const escape = (value: string) => value.replace(/[\\()]/g, "\\$&");
  const stream = [...fields.map(field => ({ ...field,
    text: options.replacements && Object.hasOwn(options.replacements, field.text)
      ? options.replacements[field.text]! : field.text })), ...options.additions ?? []]
    .map(({ text, x, y }) => `BT /F1 ${glyphSize} Tf ${x} ${y} Td (${escape(text)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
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
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}
