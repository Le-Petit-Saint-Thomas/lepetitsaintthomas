#!/usr/bin/env python3
"""Bounded, private transport for the existing Mercurial mailbox cron."""

import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def synchronize(environment: Path) -> str:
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
        for _ in range(3):
            response.unlink(missing_ok=True)
            result = subprocess.run(
                [
                    "curl", "--disable", "--config", "-", "--silent", "--show-error", "--fail",
                    "--connect-timeout", "10", "--max-time", "510",
                    "--max-filesize", "1048576", "--output", str(response),
                    "--write-out", "%{http_code}",
                ],
                input=configuration,
                text=True,
                capture_output=True,
                timeout=530,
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
            for field in ["attempted", "completed", "failed", "continued", "deferred"]:
                if type(payload.get(field)) is not int or payload[field] < 0:
                    raise ValueError("Invalid cron continuation")
            if payload["failed"] != 0 or payload["attempted"] != (
                payload["completed"] + payload["failed"] + payload["continued"]
            ):
                raise ValueError("Cron synchronization failed")
            # An older image can still finish one bounded batch during rollout.
            # Only durable progress in a current receipt permits an immediate call.
            progressed = payload.get("progressed", 0)
            if type(progressed) is not int or progressed < 0:
                raise ValueError("Invalid cron progress")
            if payload["continued"] == 0 and payload["deferred"] == 0:
                return "completed"
            if progressed == 0:
                return "is waiting for the next timer run"
        return "will continue on the timer"


def main() -> int:
    os.umask(0o077)
    if len(sys.argv) > 2:
        print("Mercurial mailbox synchronization failed.", file=sys.stderr)
        return 1
    environment = (
        Path(sys.argv[1]) if len(sys.argv) == 2 else Path("/opt/lpst/env/mercurial.env")
    )
    try:
        outcome = synchronize(environment)
    except (OSError, ValueError, subprocess.SubprocessError):
        # Neither credential, provider/mailbox data nor curl's stderr is public.
        print("Mercurial mailbox synchronization failed.", file=sys.stderr)
        return 1
    print(f"Mercurial mailbox synchronization {outcome}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
