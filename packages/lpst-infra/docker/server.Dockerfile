# syntax=docker/dockerfile:1.28.0@sha256:bb22d9815c728170f72750f4e5b0d672e06176142e1d602c7e66c050100b7e5b

# The production image of lpst-server. Build it from the repository root:
#
#   docker build -f packages/lpst-infra/docker/server.Dockerfile .
#
# It runs the TypeScript sources with Bun, as a user without privileges,
# applies the pending migrations when it starts, and reads PORT and plain
# environment variables. Base images are pinned by digest, with the tag for
# reading, so a re-pushed tag cannot change what ships.

# Dependencies: the server's production dependencies and its workspace
# packages, and nothing the other workspaces need. Bun skips the workspaces
# listed in bun.lock whose manifests are not copied here. Optional peers
# (Better Auth's framework adapters, Drizzle's tooling) are left out: every
# package the server imports is a declared dependency.
FROM oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643 AS dependencies

WORKDIR /app

COPY package.json bun.lock ./
COPY packages/lpst-emails/package.json packages/lpst-emails/
COPY packages/lpst-server/package.json packages/lpst-server/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --ignore-scripts --omit peer --filter lpst-server

# Runtime: Node's image, for its unprivileged `node` user and because the
# host's compose file probes each service with `node`, plus the Bun binary
# that runs the server.
FROM node:26.14.0-trixie-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389

COPY --from=dependencies /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000

COPY --from=dependencies /app/node_modules node_modules
COPY --from=dependencies /app/packages/lpst-emails/node_modules packages/lpst-emails/node_modules
COPY --from=dependencies /app/packages/lpst-server/node_modules packages/lpst-server/node_modules
COPY package.json ./
COPY packages/lpst-emails/package.json packages/lpst-emails/
COPY packages/lpst-emails/src packages/lpst-emails/src
COPY packages/lpst-server/package.json packages/lpst-server/
COPY packages/lpst-server/src packages/lpst-server/src
# The migrations the server applies when it starts.
COPY packages/lpst-server/drizzle packages/lpst-server/drizzle

USER node

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
    CMD ["bun", "--eval", "const response = await fetch(`http://127.0.0.1:${process.env.PORT ?? 4000}/health`); process.exit(response.ok ? 0 : 1);"]

WORKDIR /app/packages/lpst-server

ENTRYPOINT ["bun"]
CMD ["src/main.ts"]
