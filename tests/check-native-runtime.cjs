// SPDX-License-Identifier: Apache-2.0
// Inspect actual loader mappings after loading and exercising both native addons.
// Standalone ldd on Node addons can fail on musl because Node exports N-API symbols.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const canvas = require('canvas');
const db = new Database(':memory:');
try {
  const version = db.prepare('select sqlite_version() AS version').get().version;
  console.log('SQLite:', version);
  const parts = version.split('.').map(Number);
  assert(parts.length === 3 && parts.every(Number.isSafeInteger), `Invalid SQLite version: ${version}`);
  const [major, minor, patch] = parts;
  assert(major > 3 || (major === 3 && (minor > 53 || (minor === 53 && patch >= 3))),
    `Embedded SQLite must be at least 3.53.3; got ${version}`);
  console.log('Embedded SQLite version gate PASS');
} finally {
  db.close();
}
const image = canvas.createCanvas(160, 64);
const ctx = image.getContext('2d');
ctx.font = '14px sans-serif';
ctx.fillText('NodeChirp / Тест', 5, 25);
assert.equal(image.toBuffer('image/png').subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
const mapped = [...new Set(fs.readFileSync('/proc/self/maps', 'utf8').split('\n')
  .map(line => line.match(/^\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+(\/.*)$/)?.[1])
  .filter(Boolean))].sort();
const addons = [
  '/app/node_modules/better-sqlite3/build/Release/better_sqlite3.node',
  '/app/node_modules/canvas/build/Release/canvas.node',
];
for (const addon of addons) assert(mapped.includes(addon), `Missing loaded addon: ${addon}`);
const shared = mapped.filter(file => /\.so(?:\.|$)/.test(path.basename(file)));
for (const file of shared) {
  console.log(file);
  assert(/^\/(usr\/)?lib\//.test(file), `Unexpected shared library: ${file}`);
}
for (const library of ['libcairo.so', 'libpango-1.0.so', 'libpng16.so', 'libjpeg.so', 'libgif.so', 'librsvg-2.so']) {
  assert(shared.some(file => path.basename(file).startsWith(library + '.')), `Missing system library: ${library}`);
}
console.log('Native runtime linkage PASS: actual loaded addons, system shared libraries, SQLite and PNG');
