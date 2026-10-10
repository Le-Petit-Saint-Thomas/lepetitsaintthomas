# Isolated Mercurial subscription runner

`runner.py` runs as the dedicated authenticated server user. The trusted installer owns its configuration, CLI/helper binaries and service. Its real passwd home holds the ChatGPT login. The runner receives no application environment, Docker socket or deployment membership.

The worker writes group-readable, immutable source files under a fresh UUID. A peer-authorized Unix request carries only version, UUID and manifest SHA-256. The runner checks ownership, file types, sizes and hashes, copies inputs to its private receipt directory and runs pinned Sol/Max with the complete prompt on stdin. One job may run at a time. Cancellation, socket loss and deadlines terminate the entire process group.

Inference disables plugins. Gmail enables one read operation on one protected binding, then verifies the actual completed tool event and identity. Attachment events stream before the final turn so the worker can download short-lived originals immediately. Assistant prose cannot stand in for a tool call. Success requires an actual completed turn, exit zero and bounded JSON output. Errors contain safe codes; private captures stay in the runner's 0700 home. The installer/runbook owns retention and reauthorization.

Run the real-child regression suite with `python3 -m unittest discover -s services/mercurial/codex-runner -p 'test_*.py'`. These use synthetic local executables and make no provider requests.

The trusted installer adopts only the quiescent `lpst-codex-trial` passwd account and preserves its authentication in `/var/lib/lpst-codex-trial`. Protected code/configuration and the stable import lock live under root-owned `/opt/lpst-codex`; the shared `/opt/lpst` app runtime is deploy-owned and is not a trusted code ancestor. The worker mounts only `/opt/lpst-codex/bridge`, with supplementary GID62866. Root configuration fixes both mailbox identities. CLI arguments enforce the read-only app/account policy for every invocation. Installing the runner starts no mailbox timer.
