# Fixture tools and Linux test dependencies; source stays on a read-only mount.
FROM caddy:2.11.4 AS caddy
FROM docker:29.8.2-cli AS dockercli
FROM node:26.13.1-bookworm-slim
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
RUN useradd --system --create-home --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
RUN apt-get update && apt-get install -y --no-install-recommends age sqlite3 python3 postgresql-15 systemd openssh-client openssh-server curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"

# Pinned Bun canary (matches .bun-version and CI) for native `bun test` with `onTestFinished`.
ARG BUN_VERSION=1.4.5-canary.20261203.1
ARG BUN_SHA256=f3b6d67fa8cc100028bf6163a91d56e3c412c4b22c5de23915aadcb30bee8ce8
RUN curl --fail --silent --show-error --location --output /tmp/bun.tgz \
      "https://registry.npmjs.org/@oven/bun-linux-x64/-/bun-linux-x64-${BUN_VERSION}.tgz" \
    && echo "${BUN_SHA256}  /tmp/bun.tgz" | sha256sum --check --strict \
    && tar --extract --gzip --file /tmp/bun.tgz --directory /tmp package/bin/bun \
    && install -m 0755 /tmp/package/bin/bun /usr/local/bin/bun \
    && ln -sf /usr/local/bin/bun /usr/local/bin/bunx \
    && rm -rf /tmp/bun.tgz /tmp/package

# Keep the locked workspace resolutions. Native
# bindings must come from this Linux install, not the host checkout's install.
WORKDIR /opt/lpst-test
COPY package.json bun.lock ./
COPY packages/lpst-infra/package.json packages/lpst-infra/
RUN bun install --frozen-lockfile --ignore-scripts --filter lpst-infra --filter lepetitsaintthomas \
    && mkdir -p /workspace \
    && mv node_modules /workspace/node_modules \
    && ln -s /workspace/node_modules node_modules
# Linux fixture runners explicitly request an anonymous child volume at this path.
# Docker seeds it before mounting source; --rm removes it after the run.
# Short tool helpers use the image without allocating a dependency volume.
WORKDIR /workspace
