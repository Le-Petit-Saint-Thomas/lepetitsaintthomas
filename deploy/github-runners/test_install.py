from pathlib import Path
import subprocess
import unittest

from test_worker import ROOT


class InstallerTests(unittest.TestCase):
    def test_unit_restricts_controller_to_its_own_state(self):
        path = ROOT / 'lpst-runner-controller.service'
        self.assertTrue(path.exists(), 'restricted unit is not implemented')
        text = path.read_text()
        for contract in ['User=lpst-runner-controller', 'NoNewPrivileges=true', 'ProtectSystem=strict', 'ProtectHome=true', 'PrivateTmp=true', 'MemoryMax=256M', 'CPUQuota=20%', 'UMask=0077', 'ReadWritePaths=/var/lib/lpst-runners', 'InaccessiblePaths=-/opt/lpst-monitoring -/opt/lpst -/run/docker.sock']:
            self.assertIn(contract, text)

    def test_installer_shell_and_no_monitoring_service_mutations(self):
        path = ROOT / 'install.sh'
        self.assertTrue(path.exists(), 'installer is not implemented')
        text = path.read_text()
        subprocess.run(['bash', '-n', path], check=True)
        for forbidden in ['docker compose', 'systemctl restart', 'systemctl start', 'systemctl enable', 'usermod -aG docker']:
            self.assertNotIn(forbidden, text)


if __name__ == '__main__':
    unittest.main()
