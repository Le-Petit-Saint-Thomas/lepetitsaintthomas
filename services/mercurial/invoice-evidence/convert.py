"""Child-process converter. Native Docling structure and independent Poppler/Tesseract evidence stay separate."""
from __future__ import annotations

import csv
import hashlib
import importlib.metadata
import io
import json
import os
import re
import subprocess
import sys
from pathlib import Path

MAX_PAGES = 10
MAX_ELEMENTS = 1500
MAX_TEXT = 60_000


def command(args: list[str], timeout=15) -> str:
    result = subprocess.run(args, capture_output=True, timeout=timeout, check=True)
    if len(result.stdout) > 4 * 1024 * 1024:
        raise ValueError("command_output_limit")
    return result.stdout.decode("utf-8", errors="replace")


def page_count(path: Path) -> int:
    # Enforce before importing/loading ML models or rendering any page.
    info = command(["pdfinfo", str(path)], timeout=8)
    if re.search(r"^Encrypted:\s+yes", info, re.M):
        raise ValueError("encrypted_pdf")
    pages = re.search(r"^Pages:\s+(\d+)", info, re.M)
    if not pages or not 1 <= int(pages[1]) <= MAX_PAGES:
        raise ValueError("page_limit")
    count = int(pages[1])
    dimensions = command(["pdfinfo", "-f", "1", "-l", str(count), str(path)], timeout=8)
    sizes = re.findall(r"^Page\s+\d+\s+size:\s+([\d.]+) x ([\d.]+) pts", dimensions, re.M)
    if len(sizes) != count or any(not 1 <= float(v) <= 2000 for size in sizes for v in size):
        raise ValueError("page_dimension_limit")
    return count


def bbox(value, size=None):
    if not value:
        return None
    origin = str(value.get("coord_origin", "")).upper()
    if origin not in ("TOPLEFT", "BOTTOMLEFT"):
        return None
    return {**{key: float(value[key]) for key in ("l", "t", "r", "b")}, "unit": "pt",
            **({"pageWidth": float(size["width"]), "pageHeight": float(size["height"])} if size else {}),
            "origin": "top-left" if origin == "TOPLEFT" else "bottom-left"}


def canonical_docling(document: dict, pages: int):
    elements, warnings = [], []
    for index, text in enumerate(document.get("texts", [])):
        for occurrence, prov in enumerate(text.get("prov", [])):
            page = prov.get("page_no")
            if not isinstance(page, int) or not 1 <= page <= pages:
                warnings.append("invalid_text_provenance")
                continue
            element = {"id": f"text-{index}-{occurrence}", "page": page,
                       "source": "docling", "text": text.get("text", "")}
            bounds = bbox(prov.get("bbox"), document.get("pages", {}).get(str(page), {}).get("size"))
            if bounds:
                element["bbox"] = bounds
            elements.append(element)
    for index, table in enumerate(document.get("tables", [])):
        provenance = table.get("prov", [])
        if len(provenance) != 1 or not 1 <= provenance[0].get("page_no", 0) <= pages:
            warnings.append("ambiguous_table_page")
            continue
        for i, cell in enumerate(table.get("data", {}).get("table_cells", [])):
            element = {"id": f"table-{index}-cell-{i}", "page": provenance[0]["page_no"],
                       "source": "docling", "text": cell.get("text", ""), "table": f"table-{index}",
                       "row": cell["start_row_offset_idx"], "column": cell["start_col_offset_idx"]}
            bounds = bbox(cell.get("bbox"), document.get("pages", {}).get(str(element["page"]), {}).get("size"))
            if bounds:
                element["bbox"] = bounds
            elements.append(element)
    return elements, warnings


def native(path: Path, pages: int):
    # Runtime never downloads models or invokes remote inference. Models are baked at build time.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption
    artifacts = os.environ.get("DOCLING_ARTIFACTS_PATH")
    if not artifacts or not Path(artifacts).is_dir():
        raise ValueError("models_not_configured")
    if importlib.metadata.version("docling") != "2.129.0":
        raise ValueError("docling_version_mismatch")
    options = PdfPipelineOptions(artifacts_path=Path(artifacts), do_ocr=False,
                                 do_table_structure=True, enable_remote_services=False)
    options.accelerator_options.device = "cpu"
    options.accelerator_options.num_threads = 2
    converter = DocumentConverter(allowed_formats=[InputFormat.PDF],
                                  format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)})
    result = converter.convert(path, max_num_pages=MAX_PAGES, max_file_size=12 * 1024 * 1024,
                               page_range=(1, pages))
    elements, warnings = canonical_docling(result.document.export_to_dict(), pages)
    if getattr(result.status, "value", str(result.status)) != "success":
        warnings.append("docling_partial")
    return elements, warnings


def needs_ocr(elements: list[dict]) -> bool:
    text = "\n".join(e["text"] for e in elements)
    # A readable monetary header is not evidence that the scanned purchase grid survived.
    has_grid = any(e.get("table") is not None and e.get("row") is not None for e in elements)
    return not has_grid or len(text.strip()) < 100 or not re.search(r"\d[.,]\d{2}\b", text) or bool(re.search(r"\(cid:|\ufffd", text))


def parse_tsv(tsv: str, page: int) -> list[dict]:
    rows, result, canvas = {}, [], {}
    for word in csv.DictReader(io.StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        if word.get("level") == "1":
            canvas = {"pageWidth": int(word["width"]), "pageHeight": int(word["height"])}
        if not word.get("text", "").strip() or float(word.get("conf", "-1")) < 0:
            continue
        key = (word["block_num"], word["par_num"], word["line_num"])
        row = rows.setdefault(key, len(rows))
        left, top, width, height = (int(word[k]) for k in ("left", "top", "width", "height"))
        result.append({"id": f"ocr-{page}-{len(result)}", "source": "tesseract", "page": page,
                       "text": word["text"], "table": f"ocr-page-{page}", "row": row,
                       "column": int(word["word_num"]),
                       "bbox": {"l": left, "t": top, "r": left + width, "b": top + height, "origin": "top-left", "unit": "px", **canvas}})
        if len(result) > MAX_ELEMENTS:
            raise ValueError("ocr_element_limit")
    return result


def ocr(path: Path, page: int):
    prefix = path.parent / f"render-{page}"
    # A single page, scaled to <=2400px on either axis. No unbounded all-page render.
    command(["pdftoppm", "-f", str(page), "-l", str(page), "-singlefile", "-scale-to", "2400",
             "-r", "150", "-png", str(path), str(prefix)])
    try:
        tsv = command(["tesseract", str(prefix.with_suffix(".png")), "stdout", "-l", "fra+eng", "--psm", "6", "tsv"])
        return parse_tsv(tsv, page)
    finally:
        prefix.with_suffix(".png").unlink(missing_ok=True)


def convert(path: Path, native_extract=native, ocr_extract=ocr):
    pages = page_count(path)
    elements, warnings = native_extract(path, pages)
    page_records = []
    for page in range(1, pages + 1):
        original = [e for e in elements if e["page"] == page and e["source"] == "docling"]
        record = {"page": page, "preferred": "docling", "warnings": []}
        if needs_ocr(original):
            try:
                recovered = ocr_extract(path, page)
                if not recovered:
                    record["warnings"].append("ocr_empty")
                else:
                    # Both channels retained; the consumer uses ONE channel per page, never concatenated rows.
                    elements.extend(recovered)
                    record["preferred"] = "tesseract"
                    record["warnings"].append("independent_ocr_recovery")
            except (OSError, subprocess.SubprocessError, ValueError):
                record["warnings"].append("ocr_unavailable_or_failed")
        if not original and record["preferred"] == "docling":
            record["warnings"].append("page_without_evidence")
        page_records.append(record)
    if len(elements) > MAX_ELEMENTS or sum(len(e["text"]) for e in elements) > MAX_TEXT or any(len(e["text"]) > 4000 for e in elements):
        raise ValueError("evidence_limit")
    return {"schema": "invoice-evidence-v1", "contentHash": hashlib.sha256(path.read_bytes()).hexdigest(),
            "engineRevision": os.environ.get("INVOICE_EVIDENCE_REVISION", "unconfigured"),
            "engines": {"docling": importlib.metadata.version("docling"), "ocr": command(["tesseract", "--version"]).splitlines()[0],
                        "pipeline": "native-structure+independent-ocr-v1", "modelDigest": os.environ.get("MODEL_DIGEST", "unrecorded")},
            "pages": page_records, "elements": elements, "warnings": sorted(set(warnings))}


if __name__ == "__main__":
    source, output = map(Path, sys.argv[1:])
    output.write_text(json.dumps(convert(source), ensure_ascii=False))
