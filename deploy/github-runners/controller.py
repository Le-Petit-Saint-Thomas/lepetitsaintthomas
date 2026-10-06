#!/usr/bin/env python3
"""Provision and reap owned one-job workers without running workflows on Kuma."""
import argparse
from datetime import datetime
import fcntl
import json
import logging
import os
from pathlib import Path
import signal
import tempfile
import time
import uuid

from api import Api, ApiError
from config import LABELS, NAME_PATTERN, STARTUP_SECONDS, load_config, read_private, validate_config
from worker import render_worker

LOG = logging.getLogger('lpst-runners')


def pool_name(name):
    match = NAME_PATTERN.fullmatch(name)
    return match.group(1) if match else None


def owns(server):
    pool = pool_name(server['name'])
    labels = server.get('labels', {})
    return pool and labels.get('pool') == pool and all(labels.get(key) == value for key, value in LABELS.items())


def runner_pool(runner):
    labels = {item['name'].lower() for item in runner.get('labels', [])}
    pool = pool_name(runner['name'])
    return pool if pool and {'lpst-managed', 'lpst-' + pool}.issubset(labels) else None


def age_seconds(server, now):
    return max(0, now - datetime.fromisoformat(server['created'].replace('Z', '+00:00')).timestamp())


class Controller:
    def __init__(self, config, github, cloud, now=time.time):
        self.config = validate_config(config)
        self.github, self.cloud, self.now = github, cloud, now
        self.repo = '/repos/' + config['repository']
        self.directory = Path(config['stateDirectory'])
        if self.directory.is_symlink():
            raise ValueError('state directory cannot be a symlink')
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        metadata = self.directory.stat()
        if metadata.st_uid != os.geteuid() or metadata.st_mode & 0o077:
            raise ValueError('state directory must be private and controller-owned')
        self.state_path = self.directory / 'state.json'
        self.state = json.loads(read_private(self.state_path)) if self.state_path.exists() else {'version': 1, 'workers': {}}
        if self.state.get('version') != 1 or not isinstance(self.state.get('workers'), dict):
            raise ValueError('invalid controller state; do not reset it')
        for name, entry in self.state['workers'].items():
            if not pool_name(name) or entry.get('pool') != pool_name(name) or type(entry.get('created')) not in {int, float}:
                raise ValueError('invalid worker reservation')
        self.lock = json.loads(Path(__file__).with_name('runner-lock.json').read_text())

    def save(self):
        fd, path = tempfile.mkstemp(prefix='state-', dir=self.directory)
        try:
            with os.fdopen(fd, 'w') as out:
                json.dump(self.state, out)
                out.flush()
                os.fsync(out.fileno())
            os.replace(path, self.state_path)
            directory = os.open(self.directory, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory)
            finally:
                os.close(directory)
        finally:
            if os.path.exists(path):
                os.unlink(path)

    def queued(self):
        result = {'build': 0, 'control': 0}
        run_ids = set()
        for status in ['queued', 'in_progress']:
            run_ids.update(run['id'] for run in self.github.pages(self.repo + '/actions/runs?status=' + status, 'workflow_runs'))
        for run_id in run_ids:
            for job in self.github.pages(f'{self.repo}/actions/runs/{run_id}/jobs?filter=latest', 'jobs'):
                labels = {label.lower() for label in job.get('labels', [])}
                if job['status'] != 'queued':
                    continue
                for pool in result:
                    accepted = {'self-hosted', 'linux', 'x64', 'lpst-' + pool}
                    if 'lpst-' + pool in labels and labels.issubset(accepted):
                        result[pool] += 1
        return result

    def firewall(self, firewalls):
        candidates = [fw for fw in firewalls if fw['name'] == 'lpst-ci-workers']
        if candidates:
            if len(candidates) != 1 or candidates[0]['rules'] != [] or not all(candidates[0].get('labels', {}).get(key) == value for key, value in LABELS.items()):
                raise ValueError('worker firewall ownership/rules mismatch')
            return candidates[0]['id']
        result = self.cloud.request('POST', '/firewalls', {'name': 'lpst-ci-workers', 'labels': LABELS, 'rules': []})
        firewalls.append(result['firewall'])
        return result['firewall']['id']

    def check_ip(self, server):
        ipv4 = server.get('public_net', {}).get('ipv4')
        if not ipv4 or not ipv4.get('id'):
            return  # Cloud creation can briefly precede IP allocation.
        ip = self.cloud.request('GET', f"/primary_ips/{ipv4['id']}")['primary_ip']
        if ip['id'] != ipv4['id'] or ip.get('assignee_id') != server['id']:
            raise ValueError('worker Primary IP attachment mismatch')
        if not ip['auto_delete']:
            self.cloud.request('PUT', f"/primary_ips/{ip['id']}", {'auto_delete': True})

    def remove_runner(self, runner_id):
        if runner_id:
            try:
                self.github.request('DELETE', f'{self.repo}/actions/runners/{runner_id}')
            except ApiError as error:
                if error.status != 404:
                    raise

    def allocate(self, pool, firewall):
        name = f'lpst-ci-{pool}-{uuid.uuid4().hex[:16]}'
        entry = {'pool': pool, 'created': self.now()}
        self.state['workers'][name] = entry
        self.save()  # Reserve before either provider mutation; retain after ambiguity.
        jit = self.github.request('POST', self.repo + '/actions/runners/generate-jitconfig', {'name': name, 'runner_group_id': 1, 'labels': ['self-hosted', 'linux', 'x64', 'lpst-' + pool, 'lpst-managed'], 'work_folder': '_work'})
        entry['runnerId'] = jit['runner']['id']
        self.save()
        settings = self.config['pools'][pool]
        result = self.cloud.request('POST', '/servers', {
            'name': name, 'server_type': settings['serverType'], 'image': 'ubuntu-24.04', 'location': self.config['location'],
            'labels': dict(LABELS, pool=pool), 'backups': False, 'ssh_keys': [], 'firewalls': [{'firewall': firewall}],
            'public_net': {'ipv4_enabled': True, 'ipv6_enabled': False}, 'start_after_create': True,
            'user_data': render_worker(jit['encoded_jit_config'], self.lock, settings['lifetimeSeconds']),
        })
        server = result['server']
        if not owns(server) or server['name'] != name:
            raise ValueError('unexpected worker creation identity')
        entry['serverId'] = server['id']
        self.save()
        self.check_ip(server)
        LOG.info('created %s (%s)', name, server['id'])

    def tick(self, drain=False):
        repository = self.github.request('GET', self.repo)
        if repository['full_name'] != self.config['repository'] or repository['private'] is not True:
            raise ValueError('controller requires the exact private repository')
        # Complete inventories before mutations. An outage is never an empty list.
        servers = self.cloud.pages('/servers', 'servers')
        runners = self.github.pages(self.repo + '/actions/runners', 'runners')
        firewalls = self.cloud.pages('/firewalls', 'firewalls')
        demand = self.queued() if not drain else {'build': 0, 'control': 0}
        owned = {server['name']: server for server in servers if owns(server)}
        registered = {runner['name']: runner for runner in runners if runner_pool(runner)}
        workers = self.state['workers']
        for name, server in owned.items():
            workers.setdefault(name, {'pool': pool_name(name), 'created': self.now() - age_seconds(server, self.now())})
            workers[name]['serverId'] = server['id']
        for name, runner in registered.items():
            workers.setdefault(name, {'pool': pool_name(name), 'created': self.now()})
            workers[name]['runnerId'] = runner['id']
        self.save()
        for name, entry in list(workers.items()):
            server, runner = owned.get(name), registered.get(name)
            if server is None:
                # A lost cloud response gets a 15-minute reconciliation window.
                # A previously observed server disappearing is already confirmed.
                if entry.get('serverId') or self.now() - entry['created'] >= STARTUP_SECONDS:
                    self.remove_runner(runner['id'] if runner else entry.get('runnerId'))
                    del workers[name]
                    self.save()
                continue
            if server.get('protection', {}).get('delete'):
                raise ValueError('owned worker unexpectedly has delete protection; refusing mutation')
            self.check_ip(server)
            age = age_seconds(server, self.now())
            busy = runner is not None and runner.get('busy', False)
            expired = age >= self.config['pools'][entry['pool']]['lifetimeSeconds']
            idle = not busy and (drain or age >= STARTUP_SECONDS)
            if server['status'] == 'off' or expired or idle:
                self.cloud.request('DELETE', f"/servers/{server['id']}")
                LOG.info('deleted %s (%s)', name, server['id'])
                # Keep the reservation until the next full inventory proves deletion.
        if drain:
            return
        for pool, settings in self.config['pools'].items():
            entries = [(name, entry) for name, entry in workers.items() if entry['pool'] == pool]
            available = sum(not registered.get(name, {}).get('busy', False) for name, _ in entries)
            deficit = min(settings['maxWorkers'] - len(entries), demand[pool] - available)
            if deficit > 0:
                firewall = self.firewall(firewalls)
                for _ in range(deficit):
                    self.allocate(pool, firewall)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('config')
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--once', action='store_true')
    modes.add_argument('--drain', action='store_true')
    modes.add_argument('--check', action='store_true')
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    config = load_config(args.config)
    github = Api('https://api.github.com', read_private(config['githubTokenFile']))
    cloud = Api('https://api.hetzner.cloud/v1', read_private(config['hcloudTokenFile']))
    controller = Controller(config, github, cloud)
    with open(controller.directory / 'controller.lock', 'a', encoding='utf-8') as lock:
        os.chmod(lock.name, 0o600)
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.check:
            repository = github.request('GET', controller.repo)
            if repository['full_name'] != config['repository'] or not repository['private']:
                raise ValueError('unexpected repository identity')
            github.pages(controller.repo + '/actions/runners', 'runners')
            cloud.pages('/servers', 'servers')
            cloud.pages('/firewalls', 'firewalls')
            controller.queued()
            LOG.info('private repository and provider inventories verified; no mutations')
            return
        stopping = False
        def stop(*unused):
            nonlocal stopping
            stopping = True
        signal.signal(signal.SIGTERM, stop)
        signal.signal(signal.SIGINT, stop)
        while not stopping:
            try:
                controller.tick(drain=args.drain or (controller.directory / 'drain').exists())
            except (ApiError, ValueError, OSError):
                # Never render arbitrary provider JSON, tokens or worker user data.
                LOG.error('reconciliation failed; state retained, inspect provider health and credentials')
                if args.once or args.drain:
                    raise SystemExit(1) from None
            if args.once or args.drain:
                break
            for _ in range(config['pollSeconds']):
                if stopping:
                    break
                time.sleep(1)


if __name__ == '__main__':
    try:
        main()
    except (ApiError, ValueError, OSError) as error:
        LOG.error('controller preflight failed (%s)', type(error).__name__)
        raise SystemExit(1) from None
