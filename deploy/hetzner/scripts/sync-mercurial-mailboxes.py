#!/usr/bin/env python3
"""Bounded, private transport for the existing Mercurial mailbox cron."""

import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def synchronize(environment: Path) -> None:
    secrets = [
        line.partition("=")[2]
        for line in environment.read_text(encoding="utf-8").splitlines()
        if line.startswith("GMAIL_CRON_SECRET=")
    ]
    if len(secrets) != 1 or not re.fullmatch(r"[A-Za-z0-9_+/=-]{32,256}", secrets[0]):
        raise ValueError("Invalid cron credential")
    configuration = (
        'url = "https://mercurial.lepetitsaintthomas.com/api/cron/mailboxes"\n'
        f'header = "Authorization: Bearer {secrets[0]}"\n'
    )
    with tempfile.TemporaryDirectory(prefix="mercurial-mailboxes-") as directory:
        response = Path(directory) / "response.json"
        result = subprocess.run(
            [
                "curl", "--disable", "--config", "-", "--silent", "--show-error", "--fail",
                "--connect-timeout", "10", "--max-time", "270",
                "--max-filesize", "1048576", "--output", str(response),
                "--write-out", "%{http_code}",
            ],
            input=configuration,
            text=True,
            capture_output=True,
            timeout=290,
            check=False,
        )
        if (
            result.returncode != 0
            or result.stdout != "200"
            or response.stat().st_size > 1048576
        ):
            raise ValueError("Cron transport failed")
        payload = json.loads(response.read_text(encoding="utf-8"))
        if not isinstance(payload, dict) or payload.get("ok") is not True:
            raise ValueError("Cron synchronization failed")


def main() -> int:
    os.umask(0o077)
    if len(sys.argv) > 2:
        print("Mercurial mailbox synchronization failed.", file=sys.stderr)
        return 1
    environment = (
        Path(sys.argv[1]) if len(sys.argv) == 2 else Path("/opt/lpst/env/mercurial.env")
    )
    try:
        synchronize(environment)
    except (OSError, ValueError, subprocess.SubprocessError):
        # Neither credential, provider/mailbox data nor curl's stderr is public.
        print("Mercurial mailbox synchronization failed.", file=sys.stderr)
        return 1
    print("Mercurial mailbox synchronization completed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
