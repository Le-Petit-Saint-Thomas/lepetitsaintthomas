# Build from the monorepo root. Production credentials enter only at runtime.
ARG NODE_VERSION=22.23.3-bookworm-slim
FROM node:${NODE_VERSION} AS manifests
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY scripts/prepare-husky.mjs scripts/prepare-husky.mjs
COPY apps/backend/package.json apps/backend/
COPY apps/website-admin/package.json apps/website-admin/
COPY apps/website-restaurant/package.json apps/website-restaurant/
COPY apps/website-housing/package.json apps/website-housing/
COPY apps/mercurial/package.json apps/mercurial/
COPY libs/api-hooks/package.json libs/api-hooks/
COPY libs/shared-ui/package.json libs/shared-ui/
COPY libs/mercurial/auth/package.json libs/mercurial/auth/
COPY libs/mercurial/database/package.json libs/mercurial/database/
COPY libs/mercurial/design-system/package.json libs/mercurial/design-system/
COPY libs/mercurial/typescript-config/package.json libs/mercurial/typescript-config/
COPY infra/package.json infra/
COPY tools/graft/package.json tools/graft/
FROM manifests AS dependencies
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    corepack enable pnpm && pnpm install --frozen-lockfile --filter "{./apps/mercurial}..."

FROM dependencies AS builder
COPY apps/mercurial apps/mercurial
COPY libs/mercurial libs/mercurial
COPY services/mercurial/invoice-screening services/mercurial/invoice-screening
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma generation and Next compilation do not connect to Neon or providers.
RUN pnpm --filter @lpst/mercurial-database build && \
    SKIP_ENV_VALIDATION=true \
    DATABASE_URL=postgresql://synthetic:synthetic@127.0.0.1:1/mercurial \
    BETTER_AUTH_SECRET=synthetic-cookie-secret-please-replace-1234567890 \
    MERCURIAL_URL=https://mercurial.synthetic.example \
    AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com \
    GOOGLE_CLIENT_ID=synthetic-client GOOGLE_CLIENT_SECRET=synthetic-secret \
    pnpm --filter @lpst/mercurial build
RUN mkdir -p /repo/apps/mercurial/public && \
    pnpm --filter @lpst/mercurial verify:deployment

FROM manifests AS worker-production
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    corepack enable pnpm && pnpm install --prod --frozen-lockfile --filter "{./apps/mercurial}..."
COPY apps/mercurial apps/mercurial
COPY libs/mercurial libs/mercurial
COPY services/mercurial/invoice-screening services/mercurial/invoice-screening
COPY --from=builder /repo/libs/mercurial/database/generated libs/mercurial/database/generated

FROM node:${NODE_VERSION} AS runner
WORKDIR /repo
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /repo/apps/mercurial/.next/standalone ./
COPY --from=builder --chown=node:node /repo/apps/mercurial/.next/static ./apps/mercurial/.next/static
COPY --from=builder --chown=node:node /repo/apps/mercurial/public ./apps/mercurial/public
COPY --from=worker-production --chown=node:node /repo /worker
USER node
RUN cd /worker/apps/mercurial && \
    node --conditions=react-server --import tsx scripts/verify-codex-worker.ts
EXPOSE 3000
CMD ["node", "apps/mercurial/server.js"]
