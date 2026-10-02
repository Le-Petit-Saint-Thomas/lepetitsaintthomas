#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { echo "$1" >&2; exit 2; }
[[ ${HETZNER_HOST:-} =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || fail 'Missing or invalid Hetzner host'
[[ ${HETZNER_USERNAME:-} =~ ^[a-z_][a-z0-9_-]*$ ]] || fail 'Missing or invalid Hetzner username'
[[ -n ${HETZNER_PRIVATE_KEY:-} && -n ${HETZNER_KNOWN_HOSTS:-} ]] || fail 'Verified Hetzner SSH credentials are required'
[[ -d ${RUNNER_TEMP:-} && -n ${GITHUB_ENV:-} ]] || fail 'GitHub runner paths are required'

directory=$(mktemp -d "$RUNNER_TEMP/lpst-ssh.XXXXXXXX")
complete=0
trap 'if (( ! complete )); then rm -rf -- "$directory"; fi' EXIT
printf '%s\n' "$HETZNER_PRIVATE_KEY" > "$directory/key"
printf '%s\n' "$HETZNER_KNOWN_HOSTS" > "$directory/known_hosts"
ssh-keygen -y -P '' -f "$directory/key" >/dev/null 2>&1 || fail 'Invalid noninteractive Hetzner private key'
ssh-keygen -F "$HETZNER_HOST" -f "$directory/known_hosts" >/dev/null || fail 'Known hosts must contain the verified Hetzner host'
ssh-keygen -l -f "$directory/known_hosts" >/dev/null 2>&1 || fail 'Invalid known hosts file'
cat > "$directory/config" <<EOF
Host lpst
  HostName $HETZNER_HOST
  User $HETZNER_USERNAME
  IdentityFile "$directory/key"
  IdentitiesOnly yes
  BatchMode yes
  StrictHostKeyChecking yes
  UserKnownHostsFile "$directory/known_hosts"
  GlobalKnownHostsFile /dev/null
  ConnectTimeout 10
  ServerAliveInterval 15
  ServerAliveCountMax 4
  LogLevel ERROR
EOF
printf 'LPST_SSH_CONFIG=%s\nLPST_SSH_DIR=%s\n' "$directory/config" "$directory" >> "$GITHUB_ENV"
complete=1
