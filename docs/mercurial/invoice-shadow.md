# Retired invoice shadow prototype

The Python/Docling evidence service and `/api/documents/[id]/shadow` endpoint were retired on 2026-10-05. They were a custom experimental pipeline and were not used by the current Mercurial importer. Their source remains available in Git history before this migration.

Current PDF parsing lives in `apps/mercurial/lib/extraction`; private Clef screening lives in `services/mercurial/invoice-screening` and is deployed by Pulumi. Follow [production operations](../operations/mercurial-production.md) for the active Docker, Neon Auth and Worker configuration. Historical shadow job tables may remain for data retention; no active endpoint uses them.
