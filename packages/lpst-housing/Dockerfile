# SRC https://github.com/vercel/next.js/blob/canary/examples/with-docker/Dockerfile
#
# Build context is the monorepo root (run from the repo root; docker-compose.yml
# already points its build context there):
#   docker build -f packages/lpst-housing/Dockerfile --target runner .
# Dependencies resolve through the workspace's single pnpm-lock.yaml, keeping
# the load-bearing overrides/allowBuilds from pnpm-workspace.yaml.

# ============================================
# Stage 1: Dependencies Installation Stage
# ============================================

# IMPORTANT: Node.js Version Maintenance
# This Dockerfile defaults to Node.js 24.14.1-slim to match the repo's Node 24 baseline.
# To ensure security and compatibility, update the NODE_VERSION ARG when the project's Node baseline changes.
ARG NODE_VERSION=24.14.1-slim

FROM node:${NODE_VERSION} AS dependencies

# Set working directory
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

# Install this app's dependencies with frozen lockfile for reproducible builds
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
  corepack enable pnpm && \
  pnpm install --frozen-lockfile --filter ./packages/lpst-housing

# ============================================
# Stage 2: Build Next.js application in standalone mode
# ============================================

FROM node:${NODE_VERSION} AS builder

# Set working directory
WORKDIR /repo

# Copy workspace manifests and project dependencies from dependencies stage
COPY --from=dependencies /repo ./

# Copy application source code
COPY packages/lpst-housing packages/lpst-housing

ENV NODE_ENV=production

# Public base URL of the backend API. NEXT_PUBLIC_* vars are inlined into the
# client bundle at build time, so this must be set during `next build`.
# Defaults to production; override with --build-arg for other environments.
ARG NEXT_PUBLIC_API_URL=https://api.lepetitsaintthomas.com
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# GA4 measurement id (public; inlined at build time, consent-gated at runtime).
ARG NEXT_PUBLIC_GA_ID=G-34LL2DT8L9
ENV NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the build.
# ENV NEXT_TELEMETRY_DISABLED=1

# Build Next.js application
# If you want to speed up Docker rebuilds, you can cache the build artifacts
# by adding: --mount=type=cache,target=/repo/packages/lpst-housing/.next/cache
# This caches the .next/cache directory across builds, but it also prevents
# .next/cache/fetch-cache from being included in the final image, meaning
# cached fetch responses from the build won't be available at runtime.
RUN corepack enable pnpm && pnpm --filter ./packages/lpst-housing build

# ============================================
# Stage 3: Run Next.js application
# ============================================

FROM node:${NODE_VERSION} AS runner

# Set working directory
WORKDIR /app

# Set production environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the run time.
# ENV NEXT_TELEMETRY_DISABLED=1

# Copy production assets
COPY --from=builder --chown=node:node /repo/packages/lpst-housing/public ./packages/lpst-housing/public

# Set the correct permission for prerender cache
RUN mkdir -p packages/lpst-housing/.next
RUN chown node:node packages/lpst-housing/.next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
# The standalone output mirrors the monorepo layout: the server entrypoint
# lives at packages/lpst-housing/server.js next to a trimmed root node_modules.
COPY --from=builder --chown=node:node /repo/packages/lpst-housing/.next/standalone ./
COPY --from=builder --chown=node:node /repo/packages/lpst-housing/.next/static ./packages/lpst-housing/.next/static

# If you want to persist the fetch cache generated during the build so that
# cached responses are available immediately on startup, uncomment this line:
# COPY --from=builder --chown=node:node /repo/packages/lpst-housing/.next/cache ./packages/lpst-housing/.next/cache

# Switch to non-root user for security best practices
USER node

# Expose port 3000 to allow HTTP traffic
EXPOSE 3000

# Start Next.js standalone server
CMD ["node", "packages/lpst-housing/server.js"]
