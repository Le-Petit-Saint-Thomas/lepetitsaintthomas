"""Optional local integration smoke: synthetic one-page PDF only, no private corpus or API calls.
Requires the pinned Docling installation, pre-downloaded models, pdfinfo/pdftoppm and Tesseract.
"""
from pathlib import Path
import json
import os
import tempfile

from convert import convert, ocr


def synthetic_pdf() -> bytes:
    text = [(40, 780, "INVOICE TEST-1"), (40, 760, "Supplier Example Foods"),
            (40, 740, "Buyer Example Restaurant"), (40, 720, "Invoice date 2026-09-01"),
            (45, 670, "Description"), (240, 670, "Quantity"), (320, 670, "Unit"), (390, 670, "Price HT"), (470, 670, "Net HT"),
            (45, 635, "Sample flour"), (240, 635, "2"), (320, 635, "kg"), (390, 635, "6.00"), (470, 635, "12.00"),
            (360, 590, "Total HT 12.00 EUR")]
    stream = "\n".join(f"BT /F1 12 Tf {x} {y} Td ({value}) Tj ET" for x, y, value in text)
    stream += "\n" + "\n".join(f"40 {y} m 550 {y} l S" for y in (695, 655, 620))
    stream += "\n" + "\n".join(f"{x} 620 m {x} 695 l S" for x in (40, 225, 310, 380, 460, 550))
    objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
               "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream"]
    data = b"%PDF-1.4\n"; offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(data)); data += f"{i} 0 obj\n{obj}\nendobj\n".encode()
    start = len(data)
    data += f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode()
    data += "".join(f"{offset:010d} 00000 n \n" for offset in offsets[1:]).encode()
    data += f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()
    return data


if __name__ == "__main__":
    os.environ.setdefault("INVOICE_EVIDENCE_REVISION", "synthetic-smoke")
    with tempfile.TemporaryDirectory(prefix="synthetic-evidence-smoke-") as root:
        path = Path(root) / "synthetic.pdf"; path.write_bytes(synthetic_pdf())
        result = convert(path)
        assert result["pages"] and result["elements"]
        assert any("Sample flour" in e["text"] for e in result["elements"])
        assert any(e.get("table") for e in result["elements"]), "Expected synthetic grid to produce cells"
        assert not result["warnings"], result["warnings"]
        independent = ocr(path, 1)
        assert independent and any("12.00" in e["text"] for e in independent), "Independent OCR did not recover the synthetic amount"
        print(json.dumps({"pages": len(result["pages"]), "elements": len(result["elements"]), "independent_ocr_elements": len(independent), "engines": result["engines"]}))
