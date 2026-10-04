# Tool-only fixture image; source stays on a read-only workspace mount.
FROM caddy:2.11.4 AS caddy
FROM docker:29.8.2-cli AS dockercli
FROM node:24.14.1-bookworm-slim
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
RUN useradd --system --create-home --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
RUN apt-get update && apt-get install -y --no-install-recommends age sqlite3 python3 postgresql-15 systemd openssh-client openssh-server \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"
