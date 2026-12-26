// Check npm's actual pack list, including the files loaded dynamically by n8n.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
// npm 11 returns an array. npm 12 keys the result by package name.
const [archive] = Object.values(JSON.parse(fs.readFileSync(0, 'utf8')));

assert.equal(archive.name, pkg.name);
assert.equal(archive.version, pkg.version);
assert.equal(lock.version, pkg.version);
assert.equal(lock.packages[''].version, pkg.version);

const paths = new Set(archive.files.map(file => file.path));
for (const path of [
  ...pkg.n8n.nodes,
  ...pkg.n8n.credentials,
  'dist/nodes/Habitica/habitica-icon.svg',
  'dist/nodes/Habitica/parameters/ParameterSelectTags.js',
  'README.md',
]) {
  assert.ok(paths.has(path), `Missing from the npm package: ${path}`);
}

console.log(`Checked ${archive.id} (${paths.size} files)`);
