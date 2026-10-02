# Tool-only fixture image; source stays on a read-only workspace mount.
FROM caddy:2.11.4 AS caddy
FROM node:24.14.1-bookworm-slim
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
RUN useradd --system --create-home --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
RUN apt-get update && apt-get install -y --no-install-recommends age postgresql-15 systemd openssh-client \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"
