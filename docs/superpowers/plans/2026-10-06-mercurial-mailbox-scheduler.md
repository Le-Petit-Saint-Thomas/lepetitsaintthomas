# Mercurial Mailbox Scheduler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide working daily mailbox synchronization on the existing Hetzner host while GitHub Actions billing is blocked.

**Architecture:** A dedicated protected, retained Pulumi Command installs and reconciles a hardened systemd timer and small Python transport wrapper. The wrapper runs as `deploy`, reads the existing private runtime credential and calls the existing canonical cron endpoint; the service holds the shared deployment lock. Keep the GitHub scheduler disabled to avoid duplicate calls.

**Tech Stack:** Python 3, curl, flock, systemd; existing Vitest/Linux deployment fixtures.

**Spec:** `docs/superpowers/specs/2026-10-06-mercurial-mailbox-scheduler.md`

## Global Constraints

- Daily 03:00 UTC, persistent catch-up; no account billing changes.
- Canonical HTTPS endpoint, 270-second request, 1 MiB response, no redirects/retries.
- Exact HTTP 200 and JSON `ok: true`; private credential and responses never enter logs or arguments.
- `deploy` user, shared deployment lock, independently trusted root installation.
- Preserve production rows, app image references and all existing privileged units.

## Review Focus

- A partial HTTP 200 response must still fail the service.
- Invalid/duplicate/injected credentials must fail before transport.
- Malformed JSON and non-object responses must fail without private output.
- HTTP redirects and curl failures must not leak response/error payloads or trigger retries.
- Timer/service deadlines must bound both lock contention and the request; isolated systemd qualification must include the new units.

### Task 1: Qualified host scheduler and activation

**Files:**

- Create: `deploy/hetzner/scripts/sync-mercurial-mailboxes.py` and colocated `.test.mjs`.
- Create: `deploy/hetzner/systemd/lpst-mercurial-mailboxes.{service,timer}`.
- Modify: `deploy/hetzner/test-support/verify-systemd.sh`, `deploy/hetzner/README.md`, `docs/operations/mercurial-production.md`, `apps/mercurial/AGENTS.md`.

**Interfaces:**

- Consumes: installed literal `/opt/lpst/env/mercurial.env`, existing authenticated cron endpoint and deployment lock.
- Produces: `lpst-mercurial-mailboxes.timer` and a successful/failing bounded oneshot service; no new business API or database writes outside ordinary synchronization.

- [x] Write failing transport tests covering the review focus, credential privacy and private response cleanup.
- [x] Run focused tests and confirm the scheduler is missing.
- [x] Implement the wrapper and units; include them in isolated systemd verification.
- [x] Run the full deployment suite and root checks; obtain fresh whole-change review.
- [x] Commit, push, create/attach and merge the PR, as already authorized.
- [x] Disable the GitHub scheduler, install exact merged artifacts under the shared lock, enable the timer and run the real service once.
- [x] Record verified service status, next UTC firing and scheduler ownership in the production runbook.

### Task 2: Pulumi ownership requested during execution

**Files:**

- Create: `infra/src/mercurial-mailbox-schedule.ts` and colocated `.test.ts`.
- Create: `deploy/hetzner/scripts/install-mercurial-mailboxes.sh` and colocated `.test.mjs`.
- Modify: `infra/index.ts`, `infra/src/mercurial-artifacts.ts`, `infra/Pulumi.prod.yaml.example`, the host and production runbooks.

**Interfaces:**

- Consumes: Task 1's three scheduler artifacts, the existing runtime's pinned root SSH configuration and runtime Command dependency.
- Produces: protected retained `lpst-mercurial-mailbox-schedule` reconciliation with explicit enable/generation settings, no new credential or application image.

- [x] Write failing real-entrypoint mock tests for absent configuration, invalid configuration, protected enable/disable updates and artifact tampering; write Linux installer tests for idempotence, enable/disable, lock contention, protected files and failure before writes.
- [x] Run tests RED, then implement exact-bundle staging and trusted root installation under the shared lock.
- [x] Run all infrastructure mock/build checks, deployment tests and root checks; review the complete scheduler change once.
- [x] Commit/push/attach/merge the PR, update the adopted private stack configuration, save and inspect a refreshed scheduler-only plan, and apply that same plan with refresh.
- [x] Verify a real service invocation, enabled timer, next UTC firing and unchanged application containers; commit the public activation evidence.
