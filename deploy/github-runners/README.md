# Disposable GitHub Actions runners

`lpst-kuma` runs only the restricted Python controller; repository workflow code and Docker builds run on disposable Ubuntu 24.04 VMs. No workflow targets the controller host. Pool labels are `lpst-build` (CX33, at most two workers) and `lpst-control` (CX23, at most one). Control capacity cannot consume build capacity. Each JIT runner accepts one job and then powers off. The controller deletes the server; poweroff alone does **not** stop Hetzner billing. Hetzner rounds each VM lifetime up to an hour, so a multi-job workflow incurs multiple minimum hours. The pinned runner release and SHA-256 live in `runner-lock.json`; refresh them before GitHub stops accepting an old release and requalify with a smoke job.

## Installation and activation

1. Capture monitoring container ID/start time, Caddy/Docker health, all seven fresh UP checks and available memory/disk. Use the verified dedicated SSH key and pinned known-hosts in the private operator directory documented by `docs/operations/kuma-monitoring.md`. Never change SSH verification or Kuma's runtime/ownership to install runners.
2. Create a fine-grained GitHub token limited to `Le-Petit-Saint-Thomas/lepetitsaintthomas`, with repository **Administration: read/write** and **Actions: read** (Metadata read is automatic). Do not grant Contents write, Workflows write, other repositories or organization access. Use a finite expiration and record its rotation date in private operator storage. GitHub's JIT endpoint requires Administration write. A read/write `lpst` Hetzner project token already exists in the local CLI context. A separate CI-only project/token is a future way to narrow its cloud scope.
3. Keep both token files and a copy of `config.example.json` mode 0600 outside Git. Update the two token file paths and choose an EU location with current capacity. CX33/CX23 remain the defaults. If unavailable, the operator can explicitly select same-size CPX32 for build and CPX22 for control; concurrency and lifetime caps stay fixed. Check the current price before selecting CPX: the October 6, 2026 EU API rates are €0.0569/€0.0312 per hour versus €0.0136/€0.0088 for CX, excluding IPv4 and tax. The controller never changes types or retries a failed create automatically. Use a root-private staging directory on Kuma and transfer reviewed installer/runtime files plus private inputs through pinned SSH. Files must be root-owned, with code at most 0644 and secret inputs 0600. Do not pass tokens in shell arguments, print them, source the CLI TOML as shell, or include them in GitHub repository secrets.
4. As root, run `bash STAGED_DIRECTORY/install.sh PRIVATE_CONFIG_FILE`. The installer never enables, starts or restarts a service. It refuses unsafe source directory ancestry, symlink components, public credentials and an unexpectedly privileged account. Existing controller state and monitoring resources survive reinstallation.
5. Preflight as the installed account:

   ```sh
   runuser -u lpst-runner-controller -- python3 -B /usr/local/lib/lpst-runners/controller.py /etc/lpst-runners/config.json --check
   ```

   Verify capacity for both explicitly configured server types in the chosen location before enabling. The preflight is read-only and confirms repository identity and access to Actions/provider inventories. The first smoke run additionally proves JIT write permission, cloud creation and cleanup.

6. Enable/start `lpst-runner-controller.service`. Verify its dedicated uid, private state/configuration, empty capabilities, resource caps, healthy journal and unchanged monitoring container identity/checks. The service has no inbound endpoint and no Docker/sudo access. It polls once a minute by default. State contains ownership records, never long-lived credentials.
7. Set repository variable `LPST_RUNNERS_ENABLED=true` only with a healthy controller. The feature-branch workflows then use the new labels; older main workflow definitions still use their original selectors until merged. Dispatch the existing Audit workflow on the feature branch to qualify without deploying applications, then run CI and inspect the draft PR. The new manual runner smoke workflow is dispatchable after its definition reaches main.
8. Observe job success and verify the exact worker server, automatically allocated IPv4 and JIT registration all disappear. Recheck all monitoring identities and fresh UP samples. Remove remote/private staging copies after successful installation; retain only private operator credential copies.

## Cleanup and incidents

A complete Hetzner inventory permits cleanup of conclusively stopped or expired owned workers even when GitHub is unavailable. Idle cleanup and allocation additionally require complete GitHub and firewall inventories; an API failure preserves reservations and forbids new workers. Queued demand is matched against labels; pending/idle reservations count against their pool's cap. Provisioning failures never blindly retry a chargeable server creation request. The next inventory adopts a server whose create response was lost.

Worker identities must match the exact `lpst-ci-(build|control)-<16 hex>` name, `managed-by=lpst-runners`, `repository=lpst-monorepo`, and matching `pool` label. Production/Kuma resources and protected servers are never cleanup targets. The worker firewall admits no inbound traffic. Workers receive no SSH keys or private-network attachment. IPv4 attachment is verified before enabling its auto-delete flag, and that flag is checked again before server removal.

Initial startup must be observed as running before an early poweroff is treated as completion. A preliminary off snapshot keeps its startup reservation; failed starts, boot/idle workers and unmatched registrations expire after 15 minutes. Build workers expire after 90 minutes and control workers after 45, even if busy. Actions job timeouts are shorter. The worker's systemd unit also powers it off on listener exit/failure or runtime expiry. If the controller host or Hetzner API is unavailable, powered-off resources remain billable until cleanup resumes; inspect provider inventory promptly. Never treat an active service alone as evidence of successful reconciliation: inspect recent journal messages and actual worker ages.

```sh
systemctl status lpst-runner-controller.service
journalctl -u lpst-runner-controller.service --since '-15 minutes'
```

Create `/var/lib/lpst-runners/drain` as the service account to disable allocation while retaining automatic cleanup; active jobs finish or reach their lifetime. Confirm both provider and runner inventories are empty before stopping the controller. `--drain` performs one drain reconciliation under the exclusive controller lock and is used only while the normal service is stopped. Never run two controllers with the same credentials/state or erase state to fix an error. The root installer lock and controller lock are separate.

Rotate credentials by rerunning the installer with new private inputs, perform the read-only `--check` preflight while the existing service continues running, then explicitly restart only the controller. Access preflight does not acquire the reconciliation lock or mutate controller state. Preserve worker state. Expired GitHub credentials must be renewed before their deadline. During an incident use authenticated operator APIs to remove only identities satisfying all ownership checks, verify attached IP auto-delete, and remove their exact JIT registrations. Inspect cloud action completion and Primary IP absence.

To return to hosted routing, set `LPST_RUNNERS_ENABLED=false`, drain all owned workers, and stop the controller. Hosted jobs remain blocked while the GitHub allowance is exhausted. Main merging and production deployment approval stay separate from provisioning this CI service.

## Verification

`pnpm test:runners` runs deterministic controller, transport, configuration and bootstrap tests with synthetic providers. `pnpm --filter @lpst/infra test:deploy` also runs the real Linux installer/permissions/unit fixture. CI runs the Python suite unconditionally, and `infra:test:workflows` checks routing/timeout contracts even when changes are outside Nx roots. Live VM/job/cleanup evidence belongs in the plan's execution record; local green tests do not prove provider capacity or successful activation.
