import copy
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest import mock

from test_worker import module, ROOT, REPOSITORY


class Peer:
    def __init__(self, cloud=False):
        self.cloud = cloud
        self.servers = []
        self.runners = []
        self.jobs = []
        self.calls = []
        self.fail_list = False
        self.fail_delete = False
        self.lost_create = False
        self.private = True
        self.no_firewall = False
        self.initial_status = 'running'
        self.firewall = {'id': 50, 'name': 'lpst-ci-workers', 'labels': {'managed-by': 'lpst-runners', 'repository': 'lpst-monorepo'}, 'rules': []}

    def pages(self, path, key):
        if self.fail_list:
            raise RuntimeError('synthetic inventory outage')
        if key == 'servers':
            return copy.deepcopy(self.servers)
        if key == 'firewalls':
            return [] if self.no_firewall else [copy.deepcopy(self.firewall)]
        if key == 'runners':
            return copy.deepcopy(self.runners)
        if key == 'workflow_runs':
            return [{'id': 1}] if 'status=queued' in path else []
        if key == 'jobs':
            return copy.deepcopy(self.jobs)
        raise AssertionError(path)

    def request(self, method, path, body=None):
        self.calls.append((method, path, copy.deepcopy(body)))
        if method == 'GET' and path == '/repos/' + REPOSITORY:
            return {'full_name': REPOSITORY, 'private': self.private}
        if path.endswith('/generate-jitconfig'):
            runner = {'id': len(self.runners) + 100, 'name': body['name'], 'labels': [{'name': label} for label in body['labels']], 'busy': False, 'status': 'offline'}
            self.runners.append(runner)
            return {'runner': copy.deepcopy(runner), 'encoded_jit_config': 'c2luZ2xlLWpvYg=='}
        if self.cloud and method == 'POST' and path == '/servers':
            sid = len(self.servers) + 200
            server = {'id': sid, 'name': body['name'], 'labels': body['labels'], 'created': datetime.fromtimestamp(10000, timezone.utc).isoformat(), 'status': self.initial_status, 'protection': {'delete': False}, 'public_net': {'ipv4': {'id': sid + 1000}}}
            self.servers.append(server)
            if self.lost_create:
                raise RuntimeError('lost response after provider committed create')
            return {'server': copy.deepcopy(server)}
        if self.cloud and method == 'POST' and path == '/firewalls':
            self.no_firewall = False
            return {'firewall': copy.deepcopy(self.firewall)}
        if self.cloud and method == 'GET' and path.startswith('/primary_ips/'):
            ip = int(path.rsplit('/', 1)[1])
            return {'primary_ip': {'id': ip, 'assignee_id': ip - 1000, 'auto_delete': False}}
        if method == 'DELETE':
            if self.fail_delete:
                raise RuntimeError('synthetic delete failure')
            sid = int(path.rsplit('/', 1)[1])
            if self.cloud:
                self.servers = [item for item in self.servers if item['id'] != sid]
            else:
                self.runners = [item for item in self.runners if item['id'] != sid]
            return {}
        if self.cloud and method == 'PUT' and path.startswith('/primary_ips/'):
            return {}
        raise AssertionError((method, path, body))


def job(pool='build', status='queued'):
    return {'id': 1, 'status': status, 'labels': ['self-hosted', 'Linux', 'X64', 'lpst-' + pool]}


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.module = module(self, 'controller')
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.config = json.loads((ROOT / 'config.example.json').read_text())
        self.config['stateDirectory'] = str(Path(self.temp.name).resolve())
        self.cloud, self.github = Peer(True), Peer()
        self.now = 10000
        self.controller = self.new()

    def new(self):
        return self.module.Controller(self.config, self.github, self.cloud, now=lambda: self.now)

    def allocate(self, pool='build'):
        self.github.jobs = [job(pool)]
        self.controller.tick()
        self.github.jobs = []
        self.assertEqual(len(self.cloud.servers), 1)
        return self.cloud.servers[0], self.github.runners[0]

    def test_separate_capacity_keeps_builds_available_while_gates_wait(self):
        self.github.jobs = [job('control')] * 7 + [job()] * 7
        self.controller.tick()
        self.assertEqual([s['labels']['pool'] for s in self.cloud.servers].count('build'), 2)
        self.assertEqual([s['labels']['pool'] for s in self.cloud.servers].count('control'), 1)
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 3)

    def test_first_reconcile_creates_only_one_firewall_for_both_pools(self):
        self.cloud.no_firewall = True
        self.github.jobs = [job(), job('control')]
        self.controller.tick()
        self.assertEqual(sum(method == 'POST' and path == '/firewalls' for method, path, _ in self.cloud.calls), 1)

    def test_explicit_cpx_selection_is_used_without_automatic_type_retries(self):
        self.config['pools']['build']['serverType'] = 'cpx32'
        self.config['pools']['control']['serverType'] = 'cpx22'
        self.controller = self.new()
        self.github.jobs = [job(), job('control')]
        self.controller.tick()
        creates = [body for method, path, body in self.cloud.calls if method == 'POST' and path == '/servers']
        self.assertEqual([body['server_type'] for body in creates], ['cpx32', 'cpx22'])
        self.assertEqual(len(self.cloud.servers), 2)

    def test_busy_workers_do_not_hide_new_queued_demand(self):
        self.allocate()
        self.github.runners[0]['busy'] = True
        self.github.runners[0]['status'] = 'online'
        self.github.jobs = [job()]
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 2)

    def test_unknown_labels_and_completed_jobs_do_not_allocate(self):
        self.github.jobs = [job(status='completed'), dict(job(), labels=['ubuntu-latest']), dict(job(), labels=['self-hosted', 'lpst-build', 'windows'])]
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])

    def test_creation_has_no_admin_or_cloud_tokens_or_private_network(self):
        self.allocate()
        create = next(body for method, path, body in self.cloud.calls if method == 'POST' and path == '/servers')
        self.assertFalse(create['backups'])
        self.assertEqual(create['ssh_keys'], [])
        self.assertNotIn('networks', create)
        self.assertNotIn('github-token', create['user_data'])
        self.assertNotIn('hcloud-token', create['user_data'])
        self.assertEqual(create['firewalls'], [{'firewall': 50}])
        self.assertTrue(any(method == 'PUT' and body['auto_delete'] for method, path, body in self.cloud.calls if path.startswith('/primary_ips/')))

    def test_incomplete_cloud_inventory_never_provisions_or_cleans(self):
        self.allocate()
        self.cloud.servers[0]['status'] = 'off'
        self.cloud.fail_list = True
        before = len(self.cloud.calls)
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.assertEqual(len(self.cloud.calls), before)

    def test_single_job_shutdown_removes_server_and_registration(self):
        self.allocate()
        self.controller.tick()  # Confirm initial startup before observing shutdown.
        self.cloud.servers[0]['status'] = 'off'
        self.controller.tick()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(self.github.runners, [])
        self.assertEqual(self.controller.state['workers'], {})

    def test_cancelled_or_failed_boot_expires_after_fifteen_minutes(self):
        self.allocate()
        self.now += 901
        self.controller.tick()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(self.github.runners, [])

    def test_busy_worker_has_an_absolute_lifetime_even_after_restart(self):
        self.allocate()
        self.github.runners[0].update(busy=True, status='online')
        self.now += 5401
        self.controller = self.new()
        self.controller.tick()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])

    def test_lost_create_response_adopts_existing_worker_without_duplicate(self):
        self.github.jobs = [job()]
        self.cloud.lost_create = True
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 1)
        self.controller = self.new()
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 1)

    def test_failed_delete_preserves_capacity_and_retries(self):
        self.allocate()
        self.controller.tick()
        self.cloud.servers[0]['status'] = 'off'
        self.cloud.fail_delete = True
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.assertEqual(len(self.controller.state['workers']), 1)
        self.cloud.fail_delete = False
        self.controller.tick()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])

    def test_monitoring_and_unowned_resources_are_never_deleted(self):
        server, _ = self.allocate()
        foreign = dict(server, id=168645401, name='lpst-kuma', status='off', labels={'role': 'monitoring'}, protection={'delete': True})
        wrong_pool = dict(server, id=42, name='lpst-ci-control-0123456789abcdef', status='off')
        self.cloud.servers.extend([foreign, wrong_pool])
        self.cloud.servers[0]['protection']['delete'] = True
        self.now += 6000
        with self.assertRaises(ValueError):
            self.controller.tick()
        self.assertFalse(any(method == 'DELETE' for method, _, _ in self.cloud.calls))

    def test_ip_attachment_is_checked_before_autodelete_is_enabled(self):
        original = self.cloud.request
        def request(method, path, body=None):
            if method == 'GET' and path.startswith('/primary_ips/'):
                return {'primary_ip': {'id': 1200, 'assignee_id': 168645401, 'auto_delete': False}}
            return original(method, path, body)
        self.cloud.request = request
        self.github.jobs = [job()]
        with self.assertRaises(ValueError):
            self.controller.tick()
        self.assertFalse(any(method == 'PUT' for method, _, _ in self.cloud.calls))

    def test_restart_can_rebuild_deleted_local_state_from_owned_cloud_inventory(self):
        self.allocate()
        Path(self.temp.name, 'state.json').unlink()
        self.controller = self.new()
        self.github.jobs = [job()]
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 1)

    def test_unmatched_jit_reservation_is_bounded_without_blind_cloud_retry(self):
        original = self.cloud.request
        def request(method, path, body=None):
            if method == 'POST' and path == '/servers':
                raise RuntimeError('create did not commit')
            return original(method, path, body)
        self.cloud.request = request
        self.github.jobs = [job()]
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.github.jobs = []
        self.now += 901
        self.controller = self.new()
        self.controller.tick()
        self.assertEqual(self.github.runners, [])
        self.assertEqual(self.controller.state['workers'], {})

    def test_refuses_public_repository_and_corrupt_state(self):
        self.github.private = False
        with self.assertRaises(ValueError):
            self.controller.tick()
        Path(self.temp.name, 'state.json').write_text('not-json')
        Path(self.temp.name, 'state.json').chmod(0o600)
        with self.assertRaises(ValueError):
            self.new()

    def test_expired_cloud_worker_is_reaped_when_github_authentication_fails(self):
        self.allocate()
        self.now += 5401
        original = self.github.request
        def unavailable(method, path, body=None):
            raise self.module.ApiError('synthetic GitHub authentication failure', 401)
        self.github.request = unavailable
        with self.assertRaises(self.module.ApiError):
            self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(len(self.github.runners), 1, 'retain registration cleanup for retry')
        self.assertEqual(len(self.controller.state['workers']), 1)
        self.github.request = original
        self.controller.tick()
        self.assertEqual(self.github.runners, [])
        self.assertEqual(self.controller.state['workers'], {})

    def test_completed_cloud_worker_is_reaped_when_demand_query_fails(self):
        self.allocate()
        self.controller.tick()
        self.now += 60
        self.cloud.servers[0]['status'] = 'off'
        creations = sum(method == 'POST' and path == '/servers' for method, path, _ in self.cloud.calls)
        original = self.github.pages
        def unavailable(path, key):
            if key == 'workflow_runs':
                raise self.module.ApiError('synthetic demand outage', 503)
            return original(path, key)
        self.github.pages = unavailable
        with self.assertRaises(self.module.ApiError):
            self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(len(self.github.runners), 1)
        self.assertEqual(sum(method == 'POST' and path == '/servers' for method, path, _ in self.cloud.calls), creations)

    def test_expiry_cleanup_survives_missing_github_runner_inventory(self):
        self.allocate()
        self.now += 5401
        self.github.fail_list = True
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(len(self.controller.state['workers']), 1)

    def test_lost_creation_with_pending_initial_start_survives_early_off_snapshot(self):
        self.github.jobs = [job()]
        self.cloud.lost_create = True
        self.cloud.initial_status = 'off'
        with self.assertRaises(RuntimeError):
            self.controller.tick()
        self.now += 60
        self.controller = self.new()
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 1, 'initial start is still pending')
        self.assertEqual(sum(method == 'POST' and path == '/servers' for method, path, _ in self.cloud.calls), 1)
        self.cloud.servers[0]['status'] = 'running'
        self.now += 60
        self.controller.tick()
        self.github.jobs = []
        self.cloud.servers[0]['status'] = 'off'
        self.now += 60
        self.controller = self.new()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [], 'a confirmed shutdown is now conclusive')
        self.controller.tick()
        self.assertEqual(self.github.runners, [])

    def test_failed_initial_start_is_reaped_after_the_startup_grace(self):
        self.cloud.initial_status = 'off'
        self.allocate()
        self.now += 60
        self.controller.tick()
        self.assertEqual(len(self.cloud.servers), 1)
        self.now += 841
        self.controller.tick()
        self.controller.tick()
        self.assertEqual(self.cloud.servers, [])
        self.assertEqual(self.github.runners, [])

    def test_readonly_preflight_succeeds_while_the_service_holds_its_lock(self):
        root = Path(self.config['stateDirectory'])
        config = dict(self.config, githubTokenFile=str(root / 'github-token'), hcloudTokenFile=str(root / 'hcloud-token'))
        for key in ['githubTokenFile', 'hcloudTokenFile']:
            Path(config[key]).write_text('synthetic-private-token')
            Path(config[key]).chmod(0o600)
        config_path = root / 'config.json'
        config_path.write_text(json.dumps(config))
        config_path.chmod(0o600)
        with open(root / 'controller.lock', 'a') as lock:
            os.chmod(lock.name, 0o600)
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with mock.patch.object(self.module, 'Api', side_effect=[self.github, self.cloud]), mock.patch('sys.argv', ['controller.py', str(config_path), '--check']):
                self.module.main()
        self.assertFalse(any(method != 'GET' for method, _, _ in self.github.calls + self.cloud.calls))

    def test_drain_stops_new_workers_and_preserves_active_jobs(self):
        self.allocate()
        self.github.runners[0].update(busy=True, status='online')
        self.github.jobs = [job()] * 10
        self.controller.tick(drain=True)
        self.assertEqual(len(self.cloud.servers), 1)
        self.github.runners[0]['busy'] = False
        self.controller.tick(drain=True)
        self.assertEqual(self.cloud.servers, [])


if __name__ == '__main__':
    unittest.main()
