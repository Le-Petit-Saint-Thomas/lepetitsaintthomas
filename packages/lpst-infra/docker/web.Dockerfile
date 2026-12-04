# syntax=docker/dockerfile:1.28.0@sha256:bb22d9815c728170f72750f4e5b0d672e06176142e1d602c7e66c050100b7e5b

# The production image of one of the three Next.js sites: Next's standalone
# server with its static files, on Node, as a user without privileges.
# Build it from the repository root, naming the package:
#
#   docker build -f packages/lpst-infra/docker/web.Dockerfile \
#     --build-arg APP=lpst-restaurant .
#
# APP is lpst-restaurant, lpst-admin or lpst-housing. The image reads PORT
# and HOSTNAME at runtime. Base images are pinned by digest, with the tag
# for reading.

ARG APP

# Bun installs the workspace; Node runs Next, as in CI.
FROM oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643 AS bun

FROM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5 AS build

ARG APP

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

# The site and the workspace packages it compiles, and nothing the other
# workspaces need. Bun skips the workspaces listed in bun.lock whose
# manifests are not copied here.
COPY package.json bun.lock ./
COPY packages/lpst-api-hooks/package.json packages/lpst-api-hooks/
COPY packages/lpst-ui/package.json packages/lpst-ui/
COPY packages/${APP}/package.json packages/${APP}/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --filter "${APP}"

COPY tsconfig.base.json ./
COPY types ./types
COPY packages/lpst-api-hooks packages/lpst-api-hooks
COPY packages/lpst-ui packages/lpst-ui
COPY packages/${APP} packages/${APP}

# NEXT_PUBLIC_* values are inlined into the browser bundles here. The
# restaurant and the backoffice read theirs from their committed
# .env.production; these defaults are the housing site's.
ARG NEXT_PUBLIC_API_URL=https://api.lepetitsaintthomas.com
ARG NEXT_PUBLIC_GA_ID=G-34LL2DT8L9
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID

# Cloudflare Turnstile's site key (the stack's edge output turnstileSiteKey);
# empty, the forms show no widget. It is an ARG only, and unset when empty:
# Next prefers any variable already set, even an empty one, to the value in
# a site's .env.production.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAGSYW-TKuPBcu1MB

RUN cd "packages/${APP}" && \
    if [ -z "${NEXT_PUBLIC_TURNSTILE_SITE_KEY}" ]; then unset NEXT_PUBLIC_TURNSTILE_SITE_KEY; fi && \
    ./node_modules/.bin/next build

# One path for the runtime stage, whatever the package.
RUN mkdir /out && \
    cp -R "packages/${APP}/.next/standalone/." /out/ && \
    cp -R "packages/${APP}/.next/static" "/out/packages/${APP}/.next/static" && \
    cp -R "packages/${APP}/public" "/out/packages/${APP}/public" && \
    mkdir -p "/out/packages/${APP}/.next/cache"

# Runtime: the traced server only.
FROM node:26.13.1-trixie-slim@sha256:abe7e5a82b61a8ef67b315b85497c9e65173387ccf2f4a029248184b8e020be5

ARG APP

WORKDIR /app

# Docker sets HOSTNAME to the container id, which Next would listen on.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    APP=${APP}

COPY --from=build /out ./

# The files belong to root and stay read-only; only Next's cache is the
# server's to write.
RUN chown node:node "packages/${APP}/.next/cache"

USER node

EXPOSE 3000

# Any answer below 500 means the server is up.
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
    CMD ["node", "--eval", "fetch(`http://127.0.0.1:${process.env.PORT}/`, { redirect: 'manual' }).then((response) => process.exit(response.status < 500 ? 0 : 1), () => process.exit(1));"]

CMD ["sh", "-c", "exec node \"packages/${APP}/server.js\""]
