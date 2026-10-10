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
RUN mkdir -p /opt/codex-assets && \
    curl -fsSL https://github.com/openai/codex/releases/download/rust-v0.160.0/codex-x86_64-unknown-linux-musl.tar.gz -o /opt/codex-assets/codex.tar.gz && \
    curl -fsSL https://github.com/openai/codex/releases/download/rust-v0.160.0/codex-code-mode-host-x86_64-unknown-linux-musl.tar.gz -o /opt/codex-assets/helper.tar.gz && \
    echo '306865417d4ee7a927785852910a527f41e1e159add390ac5ae3accb67d44a13  /opt/codex-assets/codex.tar.gz' | sha256sum -c - && \
    echo 'ac6cd6288f0e39f46a33eba1cfd37711651f14f33dbc73d6a1b82eb45e038cac  /opt/codex-assets/helper.tar.gz' | sha256sum -c - && \
    useradd --system --create-home --home-dir /var/lib/lpst-codex-trial --shell /usr/sbin/nologin lpst-codex-trial && \
    chmod 0700 /var/lib/lpst-codex-trial && \
    printf '%s' '{"synthetic":"existing-login"}' > /var/lib/lpst-codex-trial/auth.json && \
    chown lpst-codex-trial:lpst-codex-trial /var/lib/lpst-codex-trial/auth.json && chmod 0600 /var/lib/lpst-codex-trial/auth.json
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"

# Keep the reviewed workspace resolutions, including security overrides. Native
# bindings must come from this Linux install, not the host checkout's install.
WORKDIR /opt/lpst-test
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY scripts/prepare-husky.mjs scripts/prepare-husky.mjs
COPY apps/backend/package.json apps/backend/
COPY apps/mercurial/package.json apps/mercurial/
COPY apps/website-admin/package.json apps/website-admin/
COPY apps/website-restaurant/package.json apps/website-restaurant/
COPY apps/website-housing/package.json apps/website-housing/
COPY libs/api-hooks/package.json libs/api-hooks/
COPY libs/shared-ui/package.json libs/shared-ui/
COPY libs/mercurial/auth/package.json libs/mercurial/auth/
COPY libs/mercurial/database/package.json libs/mercurial/database/
COPY libs/mercurial/design-system/package.json libs/mercurial/design-system/
COPY libs/mercurial/typescript-config/package.json libs/mercurial/typescript-config/
COPY infra/package.json infra/
COPY tools/graft/package.json tools/graft/
RUN corepack enable pnpm \
    && pnpm install --frozen-lockfile --filter @lpst/infra --ignore-scripts \
    && mkdir -p /workspace \
    && mv node_modules /workspace/node_modules \
    && ln -s /workspace/node_modules node_modules
# Vitest runners explicitly request an anonymous child volume at this path.
# Docker seeds it before mounting source; --rm removes it after the run.
# Short tool helpers use the image without allocating a dependency volume.
WORKDIR /workspace
