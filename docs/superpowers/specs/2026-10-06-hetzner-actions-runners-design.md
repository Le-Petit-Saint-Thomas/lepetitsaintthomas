# Disposable Hetzner Actions runners

The owner wants this private monorepo's Actions workflows to run after its GitHub-hosted allowance is exhausted. The research chat `Research cheap Hetzner runners` (01a1109a-db67-70e1-a481-52342126349d) selected disposable Hetzner VMs and verified that `lpst-kuma` has capacity for lightweight provisioning. The owner requested both a plan and its execution, and authorized creating a repository-scoped GitHub credential and using the existing `lpst` cloud context.

## Architecture

A Python 3.12 standard-library controller polls this repository's queued Actions jobs from `lpst-kuma`. It never checks out or executes workflow code there. GitHub's just-in-time runner API gives each VM a credential for one job; the VM receives neither the cloud token nor the controller's repository administration token. All workflow jobs, including provisioning and cleanup, require zero GitHub-hosted execution after activation. The controller replaces the research's Cyclenerd create/delete jobs: running those jobs on the persistent monitoring host would allow repository workflow changes to execute there.

Two pools prevent deploy polling from occupying build capacity: `lpst-build` uses CX33 (4 shared vCPUs, 8 GB, 80 GB), with two workers; `lpst-control` uses CX23, with one worker. Both use Ubuntu 24.04/x64. Build jobs have a 60-minute Actions timeout and a 90-minute cloud lifetime; control jobs have a 35-minute Actions timeout and a 45-minute lifetime. Existing shorter timeouts stay shorter. Startup/idle registrations expire after 15 minutes. VMs power off after their single job; the controller deletes them and their automatically deleted IPv4s.

Capacity is checked before activation. When CX is unavailable, the operator may explicitly select same-size CPX32/CPX22 in a supported EU location after checking the higher price. The default configuration remains CX; the controller never changes types automatically or retries an ambiguous creation. Worker counts and lifetimes remain identical.

## Boundaries and failure handling

- The controller runs as a dedicated account without Docker, sudo or login, with systemd `MemoryMax=256M`, `CPUQuota=20%`, private home/tmp and a read-only filesystem except its own state. No inbound service or webhook is introduced.
- The existing cloud token is shared with protected production resources. Creation/deletion targets must match the controller's exact ownership labels, repository identity, supported pool and generated name. Protected servers are never deleted. Workers join no private networks and receive no SSH keys.
- A dedicated worker firewall denies inbound access. Automatically allocated IPv4s are verified against their server before enabling auto-delete.
- Persist pending names and JIT runner IDs atomically before cloud creation. Reconcile actual cloud resources and registrations after every restart; ambiguous creation failures retain their reservation and are resolved by listing resources, never by blindly retrying a chargeable POST.
- API failures must not erase state or assume an empty resource list. A complete cloud inventory permits conclusive shutdown/expiry cleanup independently of GitHub; idle cleanup and allocation require complete GitHub/provider inputs. Initial off snapshots retain startup grace until running has been observed. Cleanup precedes provisioning; cleanup retries, cancellation, boot failure, lost responses, abandoned registrations and absolute lifetime are covered in tests.
- The controller uses bounded HTTPS calls and paginated reads. It checks exact private repository identity. A bounded poll interval and separate pool limits control API use and simultaneous spending. Provider backups are disabled on workers. Worker logs stay local until deletion; normal job output is in Actions.

## Worker environment

Install Docker Engine/buildx, git, GitHub CLI, SSH/rsync, curl, jq, Python 3.12, build-essential, unzip, and the runner's native dependencies. Node/pnpm versions stay workflow-owned through existing setup actions; self-hosted tool-cache permissions are explicit. Pin the Actions runner release and verify its published SHA-256 before extracting; updates require reviewing the lock and requalifying the bootstrap. A JIT config is supplied through a root-private file and wiped after the listener exits. Long-lived credentials must never enter logs, subprocess arguments, worker user data, Git or PR text.

## Workflow migration and activation

Keep CI's unfiltered main/PR triggers, Nx affected selection, audit, deploy path filters, exact-commit polling, manual bypasses, environment secrets, image digests and post-deploy health checks. Use `LPST_RUNNERS_ENABLED=true` to select the new pool labels; before activation the existing `ubuntu-latest` routing remains. Wait-for-ci, shared configuration and scheduled HTTP checks use the control pool; CI, audit, image builds and Pulumi operations use the build pool. Add a credential-free manual smoke workflow and run controller tests unconditionally in CI because deployment tooling is outside Nx roots.

Live qualification installs the controller without touching Kuma/Caddy/Docker, checks monitoring identity/health before and after, validates token permissions, enables routing, and proves an actual ephemeral job and subsequent cloud/IP/runner cleanup. Push only the feature branch and create a draft PR for review. Main merge remains a separate owner decision. If live credentials or provider capacity prevent qualification, keep activation incomplete and report the exact missing step; passing local tests is not live evidence.

Rollback disables `LPST_RUNNERS_ENABLED`, stops provisioning, and drains/deletes only owned workers before stopping the controller. If hosted minutes remain exhausted, hosted jobs will still be blocked; keep self-hosted routing enabled while repairing instead of treating that fallback as working CI.

## Sources checked on 2026-10-06

- [GitHub runner routing, ephemeral runners and autoscaling](https://docs.github.com/en/actions/reference/runners/self-hosted-runners)
- [GitHub JIT API and repository permissions](https://docs.github.com/en/rest/actions/self-hosted-runners)
- [GitHub runner security](https://docs.github.com/en/actions/reference/security/secure-use)
- [Cyclenerd architecture](https://github.com/Cyclenerd/hcloud-github-runner)
- [Hetzner Cloud API](https://docs.hetzner.cloud/reference/cloud)
- [Hetzner 2026 price adjustment](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/)
