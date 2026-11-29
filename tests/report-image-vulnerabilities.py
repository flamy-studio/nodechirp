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
    # Trivy can aggregate installed Node packages under Target="Node.js".
    # Validate inventory content, not the presentation label.
    expected_os = sys.argv[2] if len(sys.argv) > 2 else "debian"
    if expected_os not in ("debian", "alpine"):
        raise ValueError("Unsupported expected OS: " + expected_os)
    os_packages = [p for r in results
                   if r.get('Class') == 'os-pkgs' and r.get('Type') == expected_os
                   for p in (r.get('Packages') or [])]
    node_packages = [p for r in results if r.get('Type') == 'node-pkg'
                     for p in (r.get('Packages') or [])]
    node_names = {p['Name'] for p in node_packages if p.get('Name') and p.get('Version')}
    required = {'fastify', 'better-sqlite3', 'canvas', 'chart.js',
                'chartjs-node-canvas', 'telegraf', 'yaml', 'zod'}
    missing = required - node_names
    print('Package inventory:', len(os_packages), expected_os + ';', len(node_packages), 'Node records')
    print('Result types:', ', '.join(sorted({str(r.get('Type')) for r in results})))
    if missing:
        print('Missing expected Node packages:', ', '.join(sorted(missing)))
        print('Detected Node packages:', ', '.join(sorted(node_names)) or '(none)')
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
    if os_info.get('Family') != expected_os or not any(p.get('Name') and p.get('Version') for p in os_packages) or missing:
        print('Container security gate FAIL: incomplete package inventory')
        return 1
    if counts['HIGH'] or counts['CRITICAL']:
        print('Container security gate FAIL: High/Critical findings require remediation or documented review')
        return 1
    print('Container security gate PASS: no High/Critical findings')
    return 0


if __name__ == '__main__':
    sys.exit(main())
