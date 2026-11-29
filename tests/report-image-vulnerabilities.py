"""Report every Trivy finding and block High/Critical without exceptions."""
import collections
import json
import pathlib
import sys


def main():
    report = json.loads(pathlib.Path(sys.argv[1]).read_text())
    results = report.get('Results')
    if not isinstance(results, list) or not results:
        raise ValueError('Missing scan results')
    if not any(r.get('Class') == 'os-pkgs' and r.get('Type') == 'debian' and r.get('Packages') for r in results):
        raise ValueError('Missing Debian package inventory')
    if not any(r.get('Type') == 'node-pkg' and r.get('Packages') and 'node_modules/' in r.get('Target', '') for r in results):
        raise ValueError('Missing installed Node package inventory')
    os_info = report.get('Metadata', {}).get('OS', {})
    print('Scanned OS:', os_info.get('Family'), os_info.get('Name'))
    counts = collections.Counter()
    for result in results:
        for vuln in result.get('Vulnerabilities') or []:
            severity = vuln['Severity'].upper()
            if severity not in ('UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'):
                raise ValueError('Unexpected severity: ' + severity)
            counts[severity] += 1
            print(' | '.join(str(x) for x in (severity, vuln['VulnerabilityID'], result['Target'], vuln['PkgName'], vuln.get('InstalledVersion', '-'), vuln.get('FixedVersion') or 'no fix reported', vuln.get('Status') or 'unknown')))
    print('Total:', sum(counts.values()), '(' + ', '.join(f'{s}: {counts[s]}' for s in ('UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL')) + ')')
    if counts['HIGH'] or counts['CRITICAL']:
        print('Container security gate FAIL: High/Critical findings require remediation or documented review')
        return 1
    print('Container security gate PASS: no High/Critical findings')
    return 0


if __name__ == '__main__':
    sys.exit(main())
