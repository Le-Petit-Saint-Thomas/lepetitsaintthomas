#!/bin/sh
set -eu
# Identity must be the pinned image/config revision, shared with the application.
: "${INVOICE_EVIDENCE_KEY:?Set a random service key of at least 32 characters}"
: "${INVOICE_EVIDENCE_REVISION:?Set the approved image/config revision}"
export MODEL_DIGEST="$(tr -d '\n' < /opt/model-digest)"
exec uvicorn worker:app --host 0.0.0.0 --port 8000 --workers 1 --no-access-log
