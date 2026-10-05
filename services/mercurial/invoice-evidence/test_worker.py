import asyncio
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
import convert
import worker


class ConversionTests(unittest.TestCase):
    def test_page_bounds_precede_models_and_rendering(self):
        native, ocr = AsyncMock(), AsyncMock()
        for info, code in [("Pages: 11\nEncrypted: no", "page_limit"), ("Pages: 1\nEncrypted: yes", "encrypted_pdf"), ("Pages: 0", "page_limit")]:
            with patch.object(convert, "command", return_value=info):
                with self.assertRaisesRegex(ValueError, code):
                    convert.convert(Path("unused.pdf"), native, ocr)
        native.assert_not_called(); ocr.assert_not_called()

    def test_huge_page_dimensions_are_rejected_before_native_rendering(self):
        with patch.object(convert, "command", side_effect=["Pages: 1\nEncrypted: no", "Page    1 size: 90000 x 90000 pts"]):
            with self.assertRaisesRegex(ValueError, "page_dimension_limit"):
                convert.page_count(Path("unused.pdf"))

    def test_table_cells_retain_page_row_column_and_coordinate_origin(self):
        bounds = {"l": 1, "t": 2, "r": 3, "b": 4, "coord_origin": "BOTTOMLEFT"}
        elements, warnings = convert.canonical_docling({"pages": {"2": {"size": {"width": 600, "height": 800}}}, "tables": [{"prov": [{"page_no": 2}], "data": {"table_cells": [
            {"start_row_offset_idx": 3, "start_col_offset_idx": 4, "text": "12,00", "bbox": bounds}]}}]}, 2)
        self.assertEqual(elements[0]["page"], 2)
        self.assertEqual(elements[0]["row"], 3)
        self.assertEqual(elements[0]["column"], 4)
        self.assertEqual(elements[0]["bbox"]["origin"], "bottom-left")
        self.assertEqual(elements[0]["bbox"]["unit"], "pt")
        self.assertEqual(elements[0]["bbox"]["pageHeight"], 800)
        self.assertFalse(warnings)

    def test_partial_native_header_triggers_independent_ocr_without_embedded_image(self):
        native = [{"id": "header", "page": 1, "source": "docling", "text": "Invoice legal header TOTAL 12.00 " * 10}]
        recovered = [{"id": "ocr-1", "page": 1, "source": "tesseract", "text": "Sample flour 2 kg 6,00 12,00"}]
        self.assertTrue(convert.needs_ocr(native))
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "synthetic.pdf"; path.write_bytes(b"%PDF-synthetic")
            with patch.object(convert, "page_count", return_value=1), patch.object(convert, "command", return_value="tesseract synthetic"), patch.object(convert.importlib.metadata, "version", return_value="synthetic"):
                result = convert.convert(path, lambda *_: (list(native), []), lambda *_: recovered)
        self.assertEqual(result["pages"][0]["preferred"], "tesseract")
        self.assertEqual(len(result["elements"]), 2)  # Alternatives, not merged text/rows.
        self.assertEqual(result["elements"][0]["text"], native[0]["text"])

    def test_unavailable_ocr_is_explicit_and_not_silent_success(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "synthetic.pdf"; path.write_bytes(b"%PDF-synthetic")
            def unavailable(*_): raise FileNotFoundError("missing")
            with patch.object(convert, "page_count", return_value=1), patch.object(convert, "command", return_value="tesseract synthetic"), patch.object(convert.importlib.metadata, "version", return_value="synthetic"):
                result = convert.convert(path, lambda *_: ([], []), unavailable)
        self.assertIn("ocr_unavailable_or_failed", result["pages"][0]["warnings"])
        self.assertIn("page_without_evidence", result["pages"][0]["warnings"])

    def test_render_is_per_page_and_pixel_bounded(self):
        with patch.object(convert, "command", return_value="") as run:
            convert.ocr(Path("/tmp/unused-synthetic.pdf"), 3)
        render = run.call_args_list[0].args[0]
        self.assertEqual(render[render.index("-f") + 1], "3")
        self.assertEqual(render[render.index("-l") + 1], "3")
        self.assertIn("-singlefile", render)
        self.assertEqual(render[render.index("-scale-to") + 1], "2400")

    def test_tsv_word_positions_are_preserved(self):
        tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n1\t1\t0\t0\t0\t0\t0\t0\t1800\t2400\t-1\t\n5\t1\t1\t1\t1\t1\t10\t20\t30\t40\t98\t12,00\n"
        cells = convert.parse_tsv(tsv, 2)
        self.assertEqual(cells[0]["text"], "12,00")
        self.assertEqual(cells[0]["bbox"], {"l": 10, "t": 20, "r": 40, "b": 60, "origin": "top-left", "unit": "px", "pageWidth": 1800, "pageHeight": 2400})

    def test_model_digest_tracks_content_not_build_cache_metadata(self):
        from fetch_models import model_digest
        with tempfile.TemporaryDirectory() as root:
            path = Path(root); (path / "weights").write_bytes(b"synthetic-model")
            before = model_digest(path)
            (path / ".cache").mkdir(); (path / ".cache" / "download").write_bytes(b"metadata")
            self.assertEqual(model_digest(path), before)
            (path / "weights").write_bytes(b"different-model")
            self.assertNotEqual(model_digest(path), before)


class EndpointTests(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {"INVOICE_EVIDENCE_KEY": "s" * 32, "INVOICE_EVIDENCE_REVISION": "synthetic-v1"})
        self.environment.start(); self.addCleanup(self.environment.stop)
        self.client = TestClient(worker.app)
        self.data = b"%PDF-synthetic"
        self.headers = {"Authorization": "Bearer " + "s" * 32, "Content-Type": "application/pdf", "X-Content-SHA256": hashlib.sha256(self.data).hexdigest()}

    def test_auth_magic_hash_and_upload_bounds(self):
        self.assertEqual(self.client.post("/v1/extract", content=self.data).status_code, 401)
        bad = self.client.post("/v1/extract", content=b"not pdf", headers=self.headers)
        self.assertEqual(bad.status_code, 415)
        with patch.object(worker, "MAX_BYTES", 5):
            self.assertEqual(self.client.post("/v1/extract", content=self.data, headers=self.headers).status_code, 413)
        self.assertEqual(self.client.post("/v1/extract", content=self.data, headers={**self.headers, "X-Content-SHA256": "other"}).status_code, 422)

    def test_success_cleans_up_original_and_result(self):
        paths = []
        async def child(command, disconnected):
            source, target = Path(command[-2]), Path(command[-1]); paths.extend([source, target])
            self.assertEqual(source.read_bytes(), self.data)
            target.write_text(json.dumps({"schema": "invoice-evidence-v1", "synthetic": True}))
        with patch.object(worker, "run_child", side_effect=child):
            response = self.client.post("/v1/extract", content=self.data, headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(all(not p.exists() for p in paths))


class CancellationTests(unittest.IsolatedAsyncioTestCase):
    async def test_deadline_terminates_child_process_group(self):
        async def connected(): return False
        with patch.object(worker.os, "killpg", wraps=os.killpg) as kill:
            with self.assertRaises(HTTPException) as error:
                await worker.run_child([sys.executable, "-c", "import time; time.sleep(20)"], connected, timeout=.1)
        self.assertEqual(error.exception.status_code, 504)
        self.assertGreaterEqual(kill.call_count, 1)

    async def test_disconnect_terminates_child_process_group(self):
        async def disconnected(): return True
        with self.assertRaises(HTTPException) as error:
            await worker.run_child([sys.executable, "-c", "import time; time.sleep(20)"], disconnected)
        self.assertEqual(error.exception.status_code, 499)


if __name__ == "__main__":
    unittest.main()
