"""Private, bounded PDF -> canonical evidence service. No URL inputs, cloud credentials or ledger access."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import signal
import sys
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request

MAX_BYTES = 12 * 1024 * 1024
MAX_RESULT_BYTES = 4 * 1024 * 1024
MAX_SECONDS = 65
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
_slot = asyncio.Lock()  # No unbounded waiting queue; the application owns durable jobs.


async def run_child(command: list[str], disconnected, timeout: float = MAX_SECONDS) -> None:
    """Kill the entire process group, including render/OCR grandchildren, on timeout/disconnect."""
    proc = await asyncio.create_subprocess_exec(*command, start_new_session=True,
                                               stdout=asyncio.subprocess.DEVNULL,
                                               stderr=asyncio.subprocess.DEVNULL)
    waiter = asyncio.create_task(proc.wait())
    deadline = asyncio.get_running_loop().time() + timeout
    try:
        while not waiter.done():
            if await disconnected():
                raise HTTPException(499, "request_cancelled")
            if asyncio.get_running_loop().time() >= deadline:
                raise HTTPException(504, "extraction_deadline")
            await asyncio.wait({waiter}, timeout=0.05)
        if proc.returncode != 0:
            raise HTTPException(422, "extraction_failed")
    finally:
        # Even a crashed/exited parent can leave a live OCR grandchild in its group.
        try:
            os.killpg(proc.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        if not waiter.done():
            try:
                await asyncio.wait_for(asyncio.shield(waiter), 0.5)
            except asyncio.TimeoutError:
                pass
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        await waiter


def authenticate(header: str) -> None:
    key = os.environ.get("INVOICE_EVIDENCE_KEY", "")
    if len(key) < 32 or not os.environ.get("INVOICE_EVIDENCE_REVISION"):
        raise HTTPException(503, "worker_not_configured")
    if not hmac.compare_digest(header.encode("utf-8"), ("Bearer " + key).encode("utf-8")):
        raise HTTPException(401, "unauthorized")


@app.post("/v1/extract")
async def extract(request: Request):
    authenticate(request.headers.get("authorization", ""))
    if request.headers.get("content-type", "").split(";")[0] != "application/pdf":
        raise HTTPException(415, "pdf_only")
    if _slot.locked():
        raise HTTPException(429, "worker_busy", headers={"Retry-After": "5"})
    async with _slot:
        with tempfile.TemporaryDirectory(prefix="invoice-evidence-") as root:
            original = Path(root) / "input.pdf"
            result = Path(root) / "result.json"
            size = 0
            sha = hashlib.sha256()
            # Upload time is bounded too; body is streamed to the private ephemeral directory.
            try:
                async with asyncio.timeout(10):
                    with original.open("wb") as output:
                        async for chunk in request.stream():
                            size += len(chunk)
                            if size > MAX_BYTES:
                                raise HTTPException(413, "byte_limit")
                            sha.update(chunk)
                            output.write(chunk)
            except TimeoutError:
                raise HTTPException(408, "upload_deadline") from None
            with original.open("rb") as source:
                if source.read(5) != b"%PDF-":
                    raise HTTPException(415, "invalid_pdf_magic")
            if sha.hexdigest() != request.headers.get("x-content-sha256"):
                raise HTTPException(422, "content_hash_mismatch")
            await run_child([sys.executable, str(Path(__file__).with_name("convert.py")),
                             str(original), str(result)], request.is_disconnected)
            if not result.exists() or result.stat().st_size > MAX_RESULT_BYTES:
                raise HTTPException(422, "result_limit")
            return json.loads(result.read_text())
