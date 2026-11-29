#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Collect upstream notices from the Go packages selected for Linux agent builds."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ARCHES = ('amd64', 'arm64', '386')
NOTICE = re.compile(r'^(licen[cs]e|copying|copyright|notice|patents|authors)(?:$|[._-])', re.I)
LICENSE = re.compile(r'^(licen[cs]e|copying)(?:$|[._-])', re.I)


def go(*args, env=None):
    return subprocess.check_output(['go', *args], env=env, text=True, encoding='utf-8')


def objects(raw):
    decoder = json.JSONDecoder()
    pos = 0
    while pos < len(raw):
        while pos < len(raw) and raw[pos].isspace():
            pos += 1
        if pos == len(raw):
            return
        obj, pos = decoder.raw_decode(raw, pos)
        yield obj


def ancestors(directory, root):
    directory, root = directory.resolve(), root.resolve()
    if not directory.is_relative_to(root):
        raise ValueError(f'Package outside expected root: {directory}')
    while True:
        yield directory
        if directory == root:
            return
        directory = directory.parent


def notices(directory):
    return sorted(p for p in directory.iterdir() if p.is_file() and NOTICE.match(p.name))


def main(output):
    goroot = Path(go('env', 'GOROOT').strip()).resolve()
    toolchain = go('version').strip()
    files = {}
    modules = {}
    module_arches = {}
    for arch in ARCHES:
        env = dict(os.environ, GOOS='linux', GOARCH=arch, CGO_ENABLED='0')
        for pkg in objects(go('list', '-mod=readonly', '-deps', '-json', '.', env=env)):
            module = pkg.get('Module')
            directory = Path(pkg['Dir'])
            if module and module.get('Main'):
                continue
            if module:
                if module.get('Replace'):
                    raise ValueError(f'Unexpected module replacement: {module["Path"]}')
                root = Path(module['Dir']).resolve()
                name = module['Path'] + '@' + module['Version']
                modules[name] = root
                module_arches.setdefault(name, set()).add(arch)
            else:
                root = goroot
                name = 'Go toolchain ' + toolchain.split()[2]
            for parent in ancestors(directory, root):
                for file in notices(parent):
                    relative = file.relative_to(root).as_posix()
                    files[(name, relative)] = file
    # Root license is mandatory for each selected module. Missing licenses require review.
    for name, root in sorted(modules.items()):
        if not any(LICENSE.match(p.name) for p in notices(root)):
            raise ValueError(f'No root LICENSE/COPYING for {name}; manual review required')
    for filename in ('LICENSE', 'PATENTS'):
        file = goroot / filename
        if not file.is_file():
            raise ValueError(f'Missing Go {filename}')
        files[('Go toolchain ' + toolchain.split()[2], filename)] = file
    lines = ['NodeChirp Agent — third-party license notices', toolchain,
             'Selected Linux package graph (CGO_ENABLED=0), conservative inventory;',
             'includes original license/notice files from package and module ancestors.',
             'This inventory requires manual license review before redistribution.', '',
             'Modules by target:']
    for name, arches in sorted(module_arches.items()):
        lines.append(f'{name}: {", ".join(sorted(arches))}')
    for (name, relative), file in sorted(files.items()):
        lines += ['', '=' * 72, f'{name} / {relative}', '=' * 72,
                  file.read_text(encoding='utf-8-sig')]
    Path(output).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'Collected {len(files)} notice files from Go and {len(modules)} external modules')
    for name in sorted(modules):
        print(f'{name}: {", ".join(sorted(module_arches[name]))}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('usage: agent-license-notices.py OUTPUT')
    main(sys.argv[1])
