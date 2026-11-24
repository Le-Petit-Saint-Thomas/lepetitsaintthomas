# Le Petit Saint Thomas

Websites, administration interface, and API for Le Petit Saint Thomas restaurant and Le Clos du Petit Saint Thomas holiday accommodation.

## Projects

| Path | Purpose |
| --- | --- |
| `packages/lpst-server` | API for reservations, content, and administration |
| `packages/lpst-restaurant` | Le Petit Saint Thomas restaurant website |
| `packages/lpst-admin` | Administration interface |
| `packages/lpst-housing` | Le Clos du Petit Saint Thomas accommodation website |
| `packages/lpst-api-hooks` | Shared API hooks and types |
| `packages/lpst-ui` | Shared interface components |
| `infra` | Infrastructure configuration |

## Development

Use Node.js 24+ with the pnpm version pinned in [package.json](package.json). Run commands from the repository root.

```sh
pnpm install --frozen-lockfile
```

The backend needs PostgreSQL and `packages/lpst-server/.env.localhost`; see [its environment example](packages/lpst-server/.env.example). Restaurant and admin include development environment files. Housing variables are listed in [its environment example](packages/lpst-housing/.env.example). Override website settings in `.env.development.local`.

```sh
pnpm nx run lpst-server:start:dev
pnpm nx run lpst-restaurant:dev
pnpm nx run lpst-admin:dev
pnpm nx run lpst-housing:dev
```

The API uses port 4000 and admin uses 3001. Restaurant and housing both default to 3000.

## Checks

```sh
pnpm build        # Build all projects
pnpm test         # Run all tests
pnpm lint         # Package lint and typechecks
pnpm check        # Workspace lint and formatting
pnpm fix          # Apply safe fixes and formatting
pnpm audit:prod   # Check production dependencies
```

Run a single target with `pnpm nx run lpst-server:build`. Infrastructure runtime tests require Docker on macOS.

Every JavaScript/TypeScript test suite uses Vitest. Put test files beside the implementation, such as `src/lib/arrival-date.test.mjs` beside `arrival-date.ts`; keep reusable fixtures in `test-support/`. Run a project's suite with `pnpm nx run lpst-server:test`, or watch it with `pnpm --filter ./packages/lpst-server test:watch`. Backend tests retain coverage and a separate TypeScript check. `pnpm test:tooling` checks Git hooks and shared configuration; CI also runs the colocated deployment workflow contracts. Deployment and monitoring runners preserve their isolated Linux/Docker fixtures.

Compatibility and security overrides are documented in [pnpm-workspace.yaml](pnpm-workspace.yaml). Review them when updating dependencies. `pnpm audit:prod` verifies the local [braces patch](patches/braces@3.0.3.patch) before auditing; remove the patch and its advisory exception when an upstream fix is available. Dependency update rules live in [renovate.json](renovate.json).

## CI / deploy

GitHub Actions checks pull requests and `main`. App or shared workspace changes on `main` deploy the existing website/API apps to the shared Hetzner host after CI passes for the same commit. Preview deployments are disabled. Manual app deployments bypass that gate.

Set repository variable `DEPLOY_TARGET=hetzner`. Leave `PULUMI_STACK` unset: Pulumi runs locally with the existing encrypted state.

GitHub secrets:

- Repository: `DOCKER_USERNAME`, `DOCKER_PASSWORD`.
- Each app environment and `infrastructure`: `HETZNER_HOST`, `HETZNER_USERNAME`, `HETZNER_PRIVATE_KEY`, `HETZNER_KNOWN_HOSTS`. Verify SSH host keys before setting known hosts.

## Infrastructure commands

Pulumi manages Hetzner, monitoring and private EU R2 buckets; DNS stays at OVH. Use the CLI version required by [packages/lpst-infra/Pulumi.yaml](packages/lpst-infra/Pulumi.yaml) and the existing stack. Configuration is described in the [stack example](packages/lpst-infra/Pulumi.prod.yaml.example) and [operator runbook](docs/operations/hetzner-migration.md).

```sh
pnpm nx run lpst-infra:preview
pnpm nx run lpst-infra:apply
```

## Runbooks

- [Deployment, backups, and recovery](packages/lpst-infra/deploy/hetzner/README.md)
- [Uptime Kuma monitoring](docs/operations/kuma-monitoring.md)
- [Gift-card Make integration](docs/operations/gift-card-make.md)
- [Migration execution log](docs/operations/hetzner-migration-execution.md)
