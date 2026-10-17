# Le Petit Saint Thomas

Websites, administration interface, and API for Le Petit Saint Thomas restaurant and Le Clos du Petit Saint Thomas holiday accommodation.

## Projects

| Path | Purpose |
| --- | --- |
| `apps/backend` | API for reservations, content, and administration |
| `apps/website-restaurant` | Le Petit Saint Thomas restaurant website |
| `apps/website-admin` | Administration interface |
| `apps/website-housing` | Le Clos du Petit Saint Thomas accommodation website |
| `libs/api-hooks` | Shared API hooks and types |
| `libs/shared-ui` | Shared interface components |
| `infra` | Infrastructure configuration |

## Development

Use Node.js 24+ with the pnpm version pinned in [package.json](package.json). Run commands from the repository root.

```sh
pnpm install --frozen-lockfile
```

The backend needs PostgreSQL and `apps/backend/.env.localhost`; see [its environment example](apps/backend/.env.example). Restaurant and admin include development environment files. Housing variables are listed in [its environment example](apps/website-housing/.env.example). Override website settings in `.env.development.local`.

```sh
pnpm nx run backend:start:dev
pnpm nx run website-restaurant:dev
pnpm nx run website-admin:dev
pnpm nx run website-housing:dev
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

Run a single target with `pnpm nx run backend:build`. Infrastructure runtime tests require Docker on macOS.

Every JavaScript/TypeScript test suite uses Vitest. Put test files beside the implementation, such as `src/lib/arrival-date.test.mjs` beside `arrival-date.ts`; keep reusable fixtures in `test-support/`. Run a project's suite with `pnpm nx run backend:test`, or watch it with `pnpm --filter ./apps/backend test:watch`. Backend tests retain coverage and a separate TypeScript check. `pnpm test:tooling` checks Git hooks and shared configuration; CI also runs the colocated deployment workflow contracts. Deployment and monitoring runners preserve their isolated Linux/Docker fixtures.

Compatibility and security overrides are documented in [pnpm-workspace.yaml](pnpm-workspace.yaml). Review them when updating dependencies. `pnpm audit:prod` verifies the local [braces patch](patches/braces@3.0.3.patch) before auditing; remove the patch and its advisory exception when an upstream fix is available. Dependency update rules live in [renovate.json](renovate.json).

## CI / deploy

GitHub Actions checks pull requests and `main`. App or shared workspace changes on `main` deploy the existing website/API apps to the shared Hetzner host after CI passes for the same commit. Preview deployments are disabled. Manual app deployments bypass that gate.

Set repository variable `DEPLOY_TARGET=hetzner`. Leave `PULUMI_STACK` unset: Pulumi runs locally with the existing encrypted state.

GitHub secrets:

- Repository: `DOCKER_USERNAME`, `DOCKER_PASSWORD`.
- Each app environment and `infrastructure`: `HETZNER_HOST`, `HETZNER_USERNAME`, `HETZNER_PRIVATE_KEY`, `HETZNER_KNOWN_HOSTS`. Verify SSH host keys before setting known hosts.

## Infrastructure commands

Pulumi manages Hetzner, monitoring and private EU R2 buckets; DNS stays at OVH. Use the CLI version required by [infra/Pulumi.yaml](infra/Pulumi.yaml) and the existing stack. Configuration is described in the [stack example](infra/Pulumi.prod.yaml.example) and [operator runbook](docs/operations/hetzner-migration.md).

```sh
pnpm nx run infra:preview
pnpm nx run infra:apply
```

## Runbooks

- [Deployment, backups, and recovery](deploy/hetzner/README.md)
- [Uptime Kuma monitoring](docs/operations/kuma-monitoring.md)
- [Gift-card Make integration](docs/operations/gift-card-make.md)
- [Migration execution log](docs/operations/hetzner-migration-execution.md)
