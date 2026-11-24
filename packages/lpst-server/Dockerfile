# Build context is the monorepo root (run from the repo root):
#   docker build -f packages/lpst-server/Dockerfile .
# Dependencies resolve through the workspace's single pnpm-lock.yaml, keeping
# the load-bearing overrides/allowBuilds from pnpm-workspace.yaml.

# ============================================
# Stage 1: Install workspace deps and build
# ============================================
# pnpm 11 needs node >=22.13, so the build stage runs on node 22; the runtime
# stage below stays on the app's original node 20.6.0 baseline.
FROM node:22-alpine AS builder

RUN corepack enable pnpm

WORKDIR /repo

# Copy the workspace manifests first to leverage Docker's caching mechanism.
# Every workspace package's package.json is needed for the frozen-lockfile
# check, even though only this app's dependencies are installed.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY scripts/prepare-husky.mjs scripts/prepare-husky.mjs
COPY packages/lpst-server/package.json packages/lpst-server/
COPY packages/lpst-admin/package.json packages/lpst-admin/
COPY packages/lpst-restaurant/package.json packages/lpst-restaurant/
COPY packages/lpst-housing/package.json packages/lpst-housing/
COPY packages/lpst-api-hooks/package.json packages/lpst-api-hooks/
COPY packages/lpst-ui/package.json packages/lpst-ui/
COPY packages/lpst-infra/package.json packages/lpst-infra/
COPY tools/graft/package.json tools/graft/

# Install this app's dependencies with a frozen lockfile (devDependencies
# included: tsc builds here and the prisma CLI runs migrations at startup)
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --filter ./packages/lpst-server

# Copy the backend source
COPY packages/lpst-server packages/lpst-server

WORKDIR /repo/packages/lpst-server

# Generate the Prisma client
RUN pnpm run prisma:generate

# Build the application for production
RUN pnpm run build

# ============================================
# Stage 2: Run on the original node baseline
# ============================================
FROM node:20.6.0-alpine

# Copy the built workspace wholesale: pnpm's node_modules are symlinks into
# the root .pnpm store, so the repo layout must be preserved.
COPY --from=builder /repo /repo

# The shared Hetzner compose file still mounts the environment file at the
# pre-monorepo-move path; keep it resolving until that file moves with the
# server rebuild.
RUN mkdir -p /repo/apps && ln -s /repo/packages/lpst-server /repo/apps/backend

WORKDIR /repo/packages/lpst-server

# Set the environment variable to run the application in production mode
ENV NODE_ENV production
ENV PORT 4000

# Expose the port that the application will run on
EXPOSE 4000

# Start the application (runs migrations, then the server)
CMD ["npm", "run", "start:migrate:prod"]
