# Build context is the monorepo root (run from the repo root):
#   docker build -f apps/backend/Dockerfile .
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
COPY apps/backend/package.json apps/backend/
COPY apps/website-admin/package.json apps/website-admin/
COPY apps/website-restaurant/package.json apps/website-restaurant/
COPY apps/website-housing/package.json apps/website-housing/
COPY libs/api-hooks/package.json libs/api-hooks/
COPY libs/shared-ui/package.json libs/shared-ui/
COPY infra/package.json infra/
COPY tools/graft/package.json tools/graft/

# Install this app's dependencies with a frozen lockfile (devDependencies
# included: tsc builds here and the prisma CLI runs migrations at startup)
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --filter ./apps/backend

# Copy the backend source
COPY apps/backend apps/backend

WORKDIR /repo/apps/backend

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

WORKDIR /repo/apps/backend

# Set the environment variable to run the application in production mode
ENV NODE_ENV production
ENV PORT 4000

# Expose the port that the application will run on
EXPOSE 4000

# Start the application (runs migrations, then the server)
CMD ["npm", "run", "start:migrate:prod"]
