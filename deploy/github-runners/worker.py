"""Cloud-init for one disposable JIT job. Never receives provider/admin tokens."""
import base64
import json
import re


def render_worker(jit_config, lock, lifetime_seconds):
    if not isinstance(jit_config, str) or not re.fullmatch(r'[A-Za-z0-9+/=]{4,20000}', jit_config):
        raise ValueError('invalid JIT configuration')
    version = lock.get('version', '')
    url = f'https://github.com/actions/runner/releases/download/v{version}/actions-runner-linux-x64-{version}.tar.gz'
    if not re.fullmatch(r'2\.\d+\.\d+', version) or lock.get('url') != url or not re.fullmatch(r'[0-9a-f]{64}', lock.get('sha256', '')):
        raise ValueError('invalid reviewed runner release')
    if type(lifetime_seconds) is not int or lifetime_seconds not in {2700, 5400}:
        raise ValueError('invalid worker lifetime')
    install = f'''#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl git gh jq openssh-client rsync python3 build-essential unzip zip sudo libicu74 libkrb5-3 zlib1g libssl3 liblttng-ust1
gh --version >/dev/null
install -d -m 0755 /etc/apt/keyrings
curl --fail --silent --show-error --retry 3 --max-time 60 https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo 'deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable' > /etc/apt/sources.list.d/docker.list
apt-get update -q
apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
id runner >/dev/null 2>&1 || useradd --create-home --shell /bin/bash runner
usermod -aG docker runner
printf 'runner ALL=(ALL) NOPASSWD:ALL\\n' > /etc/sudoers.d/lpst-worker
chmod 0440 /etc/sudoers.d/lpst-worker
install -d -o runner -g runner /opt/actions-runner /opt/hostedtoolcache
curl --fail --silent --show-error --location --retry 3 --max-time 180 '{url}' -o /tmp/runner.tar.gz
echo '{lock['sha256']}  /tmp/runner.tar.gz' | sha256sum --check --status
tar -xzf /tmp/runner.tar.gz -C /opt/actions-runner
rm -f /tmp/runner.tar.gz
chown -R runner:runner /opt/actions-runner /opt/hostedtoolcache
systemctl enable --now docker
systemctl daemon-reload
systemctl enable --now lpst-runner-job.service
'''
    job = '''#!/bin/bash
set -euo pipefail
cd /opt/actions-runner
jit=$(cat /run/lpst-runner-jit)
rm -f /run/lpst-runner-jit
exec runuser -u runner -- ./run.sh --jitconfig "$jit"
'''
    service = f'''[Unit]
Description=One disposable LPST Actions job
After=network-online.target docker.service
Wants=network-online.target
[Service]
Type=simple
WorkingDirectory=/opt/actions-runner
Environment=RUNNER_TOOL_CACHE=/opt/hostedtoolcache
Environment=AGENT_TOOLSDIRECTORY=/opt/hostedtoolcache
ExecStart=/usr/local/bin/lpst-runner-job
ExecStopPost=/usr/bin/systemctl --no-block poweroff
RuntimeMaxSec={lifetime_seconds}
TimeoutStopSec=30
Restart=no
[Install]
WantedBy=multi-user.target
'''
    files = [
        ('/usr/local/bin/lpst-worker-install', '0700', install),
        ('/usr/local/bin/lpst-runner-job', '0700', job),
        ('/etc/systemd/system/lpst-runner-job.service', '0644', service),
        # /run is tmpfs and cleared after shutdown; cloud-init itself caches user data.
        ('/run/lpst-runner-jit', '0600', jit_config),
    ]
    cloud = {'write_files': [{'path': path, 'permissions': mode, 'owner': 'root:root', 'encoding': 'b64', 'content': base64.b64encode(text.encode()).decode()} for path, mode, text in files], 'runcmd': [['bash', '/usr/local/bin/lpst-worker-install']]}
    return '#cloud-config\n' + json.dumps(cloud)
