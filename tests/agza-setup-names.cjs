// The files the phone page shares with Agza (ar/voice.js, ar/fuzzy.js, ar/bars.css) and Agza's own go to other pharmacies in the installer.
// A name that must not be in it stops the build on main, after the merge (an event's name did, 2027-01-02): here it stops the pull request.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'agza-names-'));
try {
  const r = spawnSync(process.execPath, ['--expose-internals', path.join(root, 'agza/setup/build/build.mjs'), '--names', '--out', out, '--version', '0.0.1'], { encoding: 'utf8' });
  assert.equal(r.status, 0, (r.stderr || r.stdout).slice(0, 900));
  assert.match(r.stdout, /^names ok: \d{2,}/);
} finally { fs.rmSync(out, { recursive: true, force: true }); }
console.log('PASS: agza-setup-names');
