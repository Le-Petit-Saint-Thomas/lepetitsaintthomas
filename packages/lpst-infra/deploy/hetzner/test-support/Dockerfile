# Fixture tools and Linux test dependencies; source stays on a read-only mount.
FROM caddy:2.11.4 AS caddy
FROM docker:29.8.2-cli AS dockercli
FROM node:24.14.1-bookworm-slim
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
RUN useradd --system --create-home --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
RUN apt-get update && apt-get install -y --no-install-recommends age sqlite3 python3 postgresql-15 systemd openssh-client openssh-server curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"

# Keep the reviewed workspace resolutions, including security overrides. Native
# bindings must come from this Linux install, not the host checkout's install.
WORKDIR /opt/lpst-test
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
RUN corepack enable pnpm \
    && pnpm install --frozen-lockfile --filter lpst-infra --ignore-scripts \
    && mkdir -p /workspace \
    && mv node_modules /workspace/node_modules \
    && ln -s /workspace/node_modules node_modules
# Vitest runners explicitly request an anonymous child volume at this path.
# Docker seeds it before mounting source; --rm removes it after the run.
# Short tool helpers use the image without allocating a dependency volume.
WORKDIR /workspace
