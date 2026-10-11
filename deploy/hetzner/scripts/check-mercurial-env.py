#!/usr/bin/env python3
"""Validate literal Compose raw env data; report field names, never values."""
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


def fail(field):
    raise ValueError(field)


def validate(filename):
    raw = Path(filename).read_text(encoding="utf-8")
    if len(raw.encode("utf-8")) > 131072 or "\x00" in raw or "\r" in raw:
        fail("file format")
    values = {}
    for line in raw.splitlines():
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            fail("file format")
        key, value = line.split("=", 1)
        if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key) or key in values:
            fail("duplicate or invalid key")
        values[key] = value

    def required(key):
        value = values.get(key, "")
        if not value or value != value.strip() or value.startswith(("'", '"', "REPLACE_WITH_", "REPLACE_PRIVATELY")):
            fail(key)
        return value

    def https(key):
        value = required(key)
        parts = urlsplit(value)
        if parts.scheme != "https" or not parts.hostname or parts.username or parts.password or parts.port or parts.query or parts.fragment:
            fail(key)
        return parts

    database = urlsplit(required("DATABASE_URL"))
    if database.scheme not in ("postgres", "postgresql") or not database.hostname or not database.hostname.endswith(".neon.tech") or not database.username or not database.password or database.path in ("", "/"):
        fail("DATABASE_URL")
    if database.port not in (None, 5432):
        fail("DATABASE_URL")
    if parse_qs(database.query).get("sslmode", [""])[0] not in ("require", "verify-ca", "verify-full"):
        fail("DATABASE_URL sslmode")

    if "NEON_AUTH_BASE_URL" in values or "NEON_AUTH_COOKIE_SECRET" in values:
        fail("retired managed auth configuration")
    if len(required("BETTER_AUTH_SECRET")) < 32:
        fail("BETTER_AUTH_SECRET")
    application = https("MERCURIAL_URL")
    if application.hostname != "mercurial.lepetitsaintthomas.com" or application.path not in ("", "/"):
        fail("MERCURIAL_URL")
    if values.get("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com") != "lepetitsaintthomas.com":
        fail("AUTH_ALLOWED_DOMAIN")

    account = required("R2_ACCOUNT_ID")
    if not re.fullmatch(r"[a-f0-9]{32}", account):
        fail("R2_ACCOUNT_ID")
    required("R2_ACCESS_KEY_ID")
    required("R2_SECRET_ACCESS_KEY")
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", required("R2_BUCKET")):
        fail("R2_BUCKET")
    if values.get("R2_ENDPOINT"):
        endpoint = https("R2_ENDPOINT")
        if endpoint.hostname not in (f"{account}.r2.cloudflarestorage.com", f"{account}.eu.r2.cloudflarestorage.com") or endpoint.path not in ("", "/"):
            fail("R2_ENDPOINT")

    invoice_provider = values.get("INVOICE_AI_PROVIDER", "opencode-go")
    if invoice_provider not in ("opencode-go", "deepseek", "openai", "codex-subscription"):
        fail("INVOICE_AI_PROVIDER")
    reasoning_effort = values.get("INVOICE_AI_REASONING_EFFORT", "max")
    supported_efforts = {"codex-subscription": ("max",), "opencode-go": ("max",), "deepseek": ("low", "high", "max"),
                         "openai": ("none", "low", "medium", "high", "xhigh", "max")}
    if reasoning_effort not in supported_efforts[invoice_provider]:
        fail("INVOICE_AI_REASONING_EFFORT")
    if invoice_provider == "codex-subscription":
        if values.get("INVOICE_AI_NATIVE_SOURCE_VERSION"):
            fail("INVOICE_AI_NATIVE_SOURCE_VERSION")
        # The subscription worker never dispatches to retained recovery providers.
        return
    screening_provider = values.get("MERCURIAL_SCREENING_PROVIDER")
    if screening_provider is not None and screening_provider != "openai-decisions":
        fail("MERCURIAL_SCREENING_PROVIDER")
    if screening_provider == "openai-decisions" and ("MERCURIAL_CLEF_URL" in values or "MERCURIAL_CLEF_KEY" in values):
        fail("MERCURIAL_SCREENING_PROVIDER")
    if invoice_provider == "openai" or screening_provider == "openai-decisions":
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,4096}", required("OPENAI_API_KEY")):
            fail("OPENAI_API_KEY")
        if values.get("OPENAI_API_REGION", "global") not in ("global", "eu"):
            fail("OPENAI_API_REGION")

    clef_url = values.get("MERCURIAL_CLEF_URL", "")
    clef_key = values.get("MERCURIAL_CLEF_KEY", "")
    if ("MERCURIAL_CLEF_URL" in values) != ("MERCURIAL_CLEF_KEY" in values):
        fail("MERCURIAL_CLEF_URL/MERCURIAL_CLEF_KEY pair")
    if "MERCURIAL_CLEF_URL" in values:
        https("MERCURIAL_CLEF_URL")
        if not re.fullmatch(r"https://lpst-mercurial-invoice-screening\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev/screen", clef_url):
            fail("MERCURIAL_CLEF_URL")
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,256}", clef_key):
            fail("MERCURIAL_CLEF_KEY")


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            fail("file argument")
        validate(sys.argv[1])
    except (OSError, UnicodeError, ValueError) as error:
        field = str(error) if type(error) is ValueError and str(error) in {
            "file format", "duplicate or invalid key", "DATABASE_URL", "DATABASE_URL sslmode",
            "BETTER_AUTH_SECRET", "MERCURIAL_URL", "AUTH_ALLOWED_DOMAIN", "retired managed auth configuration", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID",
            "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT", "INVOICE_AI_PROVIDER",
            "INVOICE_AI_REASONING_EFFORT", "MERCURIAL_SCREENING_PROVIDER", "OPENAI_API_KEY",
            "INVOICE_AI_NATIVE_SOURCE_VERSION",
            "OPENAI_API_REGION", "MERCURIAL_CLEF_URL",
            "MERCURIAL_CLEF_KEY", "MERCURIAL_CLEF_URL/MERCURIAL_CLEF_KEY pair", "file argument"
        } else "file format"
        print(f"Invalid Mercurial runtime environment: {field}", file=sys.stderr)
        sys.exit(2)
