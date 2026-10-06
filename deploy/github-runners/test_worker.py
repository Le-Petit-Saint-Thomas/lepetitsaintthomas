import base64
import copy
import importlib.util
import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).parent
REPOSITORY = 'Le-Petit-Saint-Thomas/lepetitsaintthomas'


def module(test, name):
    test.assertTrue((ROOT / (name + '.py')).is_file(), name + ' is not implemented')
    spec = importlib.util.spec_from_file_location(name, ROOT / (name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


class ConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.config = module(self, 'config')
        self.sample = json.loads((ROOT / 'config.example.json').read_text())

    def test_fixed_identity_and_bounded_pools(self):
        result = self.config.validate_config(self.sample)
        self.assertEqual(result['repository'], REPOSITORY)
        self.assertEqual(result['pools']['build']['maxWorkers'], 2)
        for path, value in [('repository', 'attacker/repo'), ('pollSeconds', 1)]:
            invalid = copy.deepcopy(self.sample)
            invalid[path] = value
            with self.assertRaises(ValueError):
                self.config.validate_config(invalid)
        for pool, key, value in [('build', 'maxWorkers', 100), ('control', 'serverType', 'cx53'), ('control', 'lifetimeSeconds', 999999)]:
            invalid = copy.deepcopy(self.sample)
            invalid['pools'][pool][key] = value
            with self.assertRaises(ValueError):
                self.config.validate_config(invalid)

    def test_private_file_and_symlink_refusal(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory).resolve() / 'token'
            path.write_text('private-test-token')
            path.chmod(0o600)
            self.assertEqual(self.config.read_private(path), 'private-test-token')
            path.chmod(0o644)
            with self.assertRaises(ValueError):
                self.config.read_private(path)
            path.chmod(0o600)
            link = path.parent / 'link'
            link.symlink_to(path)
            with self.assertRaises((ValueError, OSError)):
                self.config.read_private(link)

    def test_explicit_same_size_cpx_selection_keeps_the_original_limits(self):
        selected = copy.deepcopy(self.sample)
        selected['pools']['build']['serverType'] = 'cpx32'
        selected['pools']['control']['serverType'] = 'cpx22'
        self.assertEqual(self.config.validate_config(selected), selected)
        self.assertEqual(self.sample['pools']['build']['serverType'], 'cx33')
        self.assertEqual(self.sample['pools']['control']['serverType'], 'cx23')
        for pool, key, value in [
            ('build', 'serverType', 'cpx42'), ('control', 'serverType', 'cpx32'),
            ('build', 'serverType', 'cpx22'), ('control', 'serverType', 'cpx21'),
            ('build', 'maxWorkers', 3), ('control', 'lifetimeSeconds', 5400),
        ]:
            invalid = copy.deepcopy(selected)
            invalid['pools'][pool][key] = value
            with self.assertRaises(ValueError):
                self.config.validate_config(invalid)

    def test_private_reads_refuse_symlinked_parent_directories(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            private = root / 'private'
            private.mkdir(mode=0o700)
            token = private / 'token'
            token.write_text('private-test-token')
            token.chmod(0o600)
            link = root / 'link'
            link.symlink_to(private, target_is_directory=True)
            with self.assertRaises((ValueError, OSError)):
                self.config.read_private(link / 'token')

    def test_private_reads_refuse_replaceable_parent_directories(self):
        with tempfile.TemporaryDirectory() as directory:
            private = Path(directory).resolve() / 'private'
            private.mkdir(mode=0o700)
            token = private / 'token'
            token.write_text('private-test-token')
            token.chmod(0o600)
            private.chmod(0o777)
            try:
                with self.assertRaises(ValueError):
                    self.config.read_private(token)
            finally:
                private.chmod(0o700)

    def test_invalid_paths_and_unknown_options_fail_closed(self):
        for key, value in [('githubTokenFile', 'relative/token'), ('stateDirectory', '/tmp/x/../y'), ('unexpected', True)]:
            invalid = copy.deepcopy(self.sample)
            invalid[key] = value
            with self.assertRaises(ValueError):
                self.config.validate_config(invalid)


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.worker = module(self, 'worker')
        self.lock = json.loads((ROOT / 'runner-lock.json').read_text())

    def files(self):
        cloud = self.worker.render_worker(base64.b64encode(b'single-job-config').decode(), self.lock, 5400)
        self.assertLess(len(cloud.encode()), 32768)
        return cloud, {item['path']: base64.b64decode(item['content']).decode() for item in json.loads(cloud.split('\n', 1)[1])['write_files']}

    def test_native_tools_verified_runner_and_writable_toolcache(self):
        cloud, files = self.files()
        install = files['/usr/local/bin/lpst-worker-install']
        self.assertIn('docker-buildx-plugin', install)
        self.assertIn('docker-compose-plugin', install)
        self.assertIn('python3', install)
        self.assertIn('sha256sum --check', install)
        self.assertIn(self.lock['sha256'], install)
        self.assertIn('/opt/hostedtoolcache', install)
        self.assertIn('chown -R runner:runner', install)
        self.assertNotIn('ssh_authorized_keys', cloud)
        self.assertNotIn('githubToken', cloud)
        self.assertNotIn('hcloudToken', cloud)

    def test_one_job_and_shutdown_on_success_or_failure(self):
        _, files = self.files()
        service = files['/etc/systemd/system/lpst-runner-job.service']
        self.assertIn('ExecStopPost=/usr/bin/systemctl --no-block poweroff', service)
        self.assertIn('RuntimeMaxSec=5400', service)
        job = files['/usr/local/bin/lpst-runner-job']
        self.assertIn('--jitconfig', job)
        self.assertIn('rm -f', job)
        for path in ['/usr/local/bin/lpst-runner-job', '/usr/local/bin/lpst-worker-install']:
            subprocess.run(['bash', '-n'], input=files[path], text=True, check=True)

    def test_existing_deployment_gates_have_their_required_native_cli(self):
        workflows = ROOT.parent.parent / '.github/workflows'
        gates = [path for path in workflows.glob('*.yml') if 'gh api ' in path.read_text()]
        self.assertGreaterEqual(len(gates), 6, 'qualify the existing deployment gates')
        _, files = self.files()
        install = files['/usr/local/bin/lpst-worker-install']
        packages = set()
        for line in install.splitlines():
            if re.match(r'^apt-get install ', line):
                packages.update(shlex.split(line)[2:])
        self.assertIn('gh', packages, 'the real gate command must exist on a fresh worker')
        self.assertIn('gh --version', install, 'verify the native CLI before accepting a job')

    def test_rejects_shell_injection_or_invalid_release_digest(self):
        for jit in ['', '$(touch /tmp/pwned)', 'a' * 40000]:
            with self.assertRaises(ValueError):
                self.worker.render_worker(jit, self.lock, 5400)
        bad = dict(self.lock, sha256='not-a-digest')
        with self.assertRaises(ValueError):
            self.worker.render_worker('YWJj', bad, 5400)
        bad = dict(self.lock, url='https://attacker.invalid/runner.tar.gz')
        with self.assertRaises(ValueError):
            self.worker.render_worker('YWJj', bad, 5400)


if __name__ == '__main__':
    unittest.main()
