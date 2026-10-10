# Build context is the monorepo root (run from the repo root; docker-compose.yml
# already points its build context there):
#   docker build -f apps/website-restaurant/Dockerfile .
# Dependencies resolve through the workspace's single pnpm-lock.yaml, keeping
# the load-bearing overrides/allowBuilds from pnpm-workspace.yaml.
FROM node:22-alpine AS BUILD_IMAGE

RUN apk add --no-cache libc6-compat
RUN corepack enable pnpm

WORKDIR /repo

# Copy the workspace manifests first to leverage Docker's caching mechanism.
# Every workspace package's package.json is needed for the frozen-lockfile
# check, even though only this app's dependency closure is installed.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY scripts/prepare-husky.mjs scripts/prepare-husky.mjs
COPY apps/backend/package.json apps/backend/
COPY apps/website-admin/package.json apps/website-admin/
COPY apps/website-housing/package.json apps/website-housing/
COPY apps/website-restaurant/package.json apps/website-restaurant/
COPY libs/api-hooks/package.json libs/api-hooks/
COPY libs/shared-ui/package.json libs/shared-ui/
COPY infra/package.json infra/
COPY tools/graft/package.json tools/graft/

# Install dependencies. `{dir}...` selects the app plus its workspace deps
# (the libs), so the libs' own dependencies are installed too.
RUN pnpm install --frozen-lockfile --filter "{./apps/website-restaurant}..."

COPY libs libs
COPY apps/website-restaurant apps/website-restaurant

# Accept build argument and set as env var for build
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# build
RUN pnpm --filter ./apps/website-restaurant build

# remove dev dependencies (CI=true lets pnpm purge node_modules without a TTY prompt)
RUN CI=true pnpm install --prod --frozen-lockfile --filter "{./apps/website-restaurant}..."

FROM node:22-alpine

WORKDIR /repo

# copy from build image — the root node_modules must come along because the
# app-level node_modules is pnpm symlinks into the root .pnpm store, and the
# libs must come along because the @lpst/* deps are symlinks into libs/
COPY --from=BUILD_IMAGE /repo/package.json ./package.json
COPY --from=BUILD_IMAGE /repo/node_modules ./node_modules
COPY --from=BUILD_IMAGE /repo/libs ./libs
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/package.json ./apps/website-restaurant/package.json
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/node_modules ./apps/website-restaurant/node_modules
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/.next ./apps/website-restaurant/.next
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/public ./apps/website-restaurant/public
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/next.config.mjs ./apps/website-restaurant/next.config.mjs
COPY --from=BUILD_IMAGE /repo/apps/website-restaurant/src/i18n/request.ts ./apps/website-restaurant/src/i18n/request.ts

WORKDIR /repo/apps/website-restaurant

EXPOSE 80

ENV PORT 80

CMD ["npm", "start"]
