# SPDX-License-Identifier: Apache-2.0
"""Regression tests for image-scan coverage and blocking behavior."""
import copy
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name('report-image-vulnerabilities.py')
NAMES = ('fastify', 'better-sqlite3', 'canvas', 'chart.js', 'chartjs-node-canvas', 'telegraf', 'yaml', 'zod')
BASE = {'Metadata': {'OS': {'Family': 'debian', 'Name': '13.8'}}, 'Results': [
    {'Class': 'os-pkgs', 'Type': 'debian', 'Target': 'Debian', 'Packages': [{'Name': 'libc6', 'Version': '2.41'}]},
    {'Class': 'lang-pkgs', 'Type': 'node-pkg', 'Target': 'Node.js', 'Packages': [{'Name': n, 'Version': '1.0'} for n in NAMES]},
]}


class ReportTests(unittest.TestCase):
    def run_report(self, report, expected_os="debian"):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / 'report.json'
            path.write_text(json.dumps(report), encoding='utf-8')
            return subprocess.run([sys.executable, str(SCRIPT), str(path), expected_os], capture_output=True, text=True)

    def test_aggregated_inventory(self):
        r = self.run_report(BASE)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('gate PASS', r.stdout)

    def test_alpine_inventory(self):
        report = copy.deepcopy(BASE)
        report['Metadata']['OS'] = {'Family': 'alpine', 'Name': '3.24.0'}
        report['Results'][0].update(Type='alpine', Packages=[{'Name': 'musl', 'Version': '1.2.5-r0'}])
        self.assertEqual(self.run_report(report, 'alpine').returncode, 0)
        self.assertNotEqual(self.run_report(report, 'debian').returncode, 0)
        report['Results'][0]['Vulnerabilities'] = [{'Severity': 'HIGH', 'VulnerabilityID': 'TEST-ALPINE', 'PkgName': 'musl'}]
        self.assertNotEqual(self.run_report(report, 'alpine').returncode, 0)

    def test_os_metadata_mismatch(self):
        report = copy.deepcopy(BASE)
        report['Metadata']['OS']['Family'] = 'alpine'
        self.assertNotEqual(self.run_report(report).returncode, 0)

    def test_per_manifest_inventory(self):
        report = copy.deepcopy(BASE)
        report['Results'][1:] = [{'Type': 'node-pkg', 'Target': f'app/node_modules/{n}/package.json', 'Packages': [{'Name': n, 'Version': '1.0'}]} for n in NAMES]
        self.assertEqual(self.run_report(report).returncode, 0)

    def test_missing_expected_package(self):
        report = copy.deepcopy(BASE)
        report['Results'][1]['Packages'].pop()
        r = self.run_report(report)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('zod', r.stdout)
        self.assertIn('incomplete package inventory', r.stdout)

    def test_missing_os_inventory(self):
        report = copy.deepcopy(BASE)
        report['Results'][0]['Packages'] = []
        self.assertNotEqual(self.run_report(report).returncode, 0)

    def test_high_and_critical_block_even_without_fix(self):
        for severity in ('HIGH', 'CRITICAL'):
            with self.subTest(severity=severity):
                report = copy.deepcopy(BASE)
                report['Results'][0]['Vulnerabilities'] = [{'Severity': severity, 'VulnerabilityID': 'TEST-1', 'PkgName': 'libc6'}]
                r = self.run_report(report)
                self.assertNotEqual(r.returncode, 0)
                self.assertIn('TEST-1', r.stdout)
                self.assertIn('gate FAIL', r.stdout)

    def test_medium_is_reported(self):
        report = copy.deepcopy(BASE)
        report['Results'][1]['Vulnerabilities'] = [{'Severity': 'MEDIUM', 'VulnerabilityID': 'TEST-2', 'PkgName': 'canvas'}]
        r = self.run_report(report)
        self.assertEqual(r.returncode, 0)
        self.assertIn('TEST-2', r.stdout)

    def test_missing_results(self):
        self.assertNotEqual(self.run_report({}).returncode, 0)

    def test_findings_printed_even_with_incomplete_inventory(self):
        report = copy.deepcopy(BASE)
        report['Results'][1]['Packages'] = []
        report['Results'][0]['Vulnerabilities'] = [{'Severity': 'HIGH', 'VulnerabilityID': 'TEST-3', 'PkgName': 'libc6'}]
        r = self.run_report(report)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('TEST-3', r.stdout)


if __name__ == '__main__':
    unittest.main()
