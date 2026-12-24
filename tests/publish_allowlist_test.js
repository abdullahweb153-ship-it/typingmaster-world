// Regression tests for what scripts/build-config.js publishes to dist/.
// Usage: node tests/publish_allowlist_test.js
// Builds a temporary copy of the project, so the real dist/ and .env are not touched.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-publish-'));
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }));
const skip = ['.git', '.env', 'dist', 'node_modules'];
for (const name of fs.readdirSync(root)) {
  if (!skip.includes(name)) fs.cpSync(path.join(root, name), path.join(work, name), { recursive: true });
}

const at = (rel) => path.join(work, rel);
const plant = (rel) => { fs.mkdirSync(path.dirname(at(rel)), { recursive: true }); fs.writeFileSync(at(rel), 'private'); };
function files(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name), prefix + e.name + '/') : [prefix + e.name]);
}
function build(extra = {}) {
  const env = Object.assign({}, process.env);
  delete env.SUPABASE_URL;
  delete env.SUPABASE_ANON_KEY;
  return spawnSync(process.execPath, [at('scripts/build-config.js')], { env: Object.assign(env, extra), encoding: 'utf8' });
}

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) pass++; else fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name);
}

// Expected output: every real site file, taken from the project itself.
const expected = files(work).filter((f) =>
  /^(css|js|assets)\//.test(f) || /^[^/]+\.html$/.test(f) ||
  ['sw.js', 'config.js', '_headers', 'site.webmanifest', 'robots.txt', 'sitemap.xml'].includes(f));
expected.push('config.runtime.js');

const planted = [
  '.git/config', '.env', '.env.production', 'private.config.json', 'dump.sql', 'audit-report.html', 'SECURITY_AUDIT.md',
  'js/.env', 'js/notes.sql', 'js/core/README.md', 'css/private.json', 'assets/SECURITY_AUDIT.md',
  'assets/secrets.txt', 'assets/.git/config'
];
// .env here holds no SUPABASE values, so the build still runs in offline mode.
planted.forEach(plant);
let linked = false;
try { fs.symlinkSync(at('private.config.json'), at('js/linked.js')); linked = true; } catch (e) { /* no symlink support */ }

const first = build();
ok('build succeeds', first.status === 0);
const published = files(at('dist')).sort();
for (const f of ['_headers', 'site.webmanifest', 'robots.txt', 'sitemap.xml']) ok(f + ' is in the root of dist', published.includes(f));
ok('every site file is published', expected.every((f) => published.includes(f)));
ok('nothing else is published', published.every((f) => expected.includes(f)));
ok('planted private files are not published', planted.every((f) => !published.includes(f)));
ok('symlinks are not published', !linked || !published.includes('js/linked.js'));
ok('no SQL, documents, tests or .git in dist', !published.some((f) => /\.(sql|md)$|(^|\/)(tests|docs|supabase|scripts|\.git)\//.test(f)));
ok('_headers is unchanged and has the CSP', fs.readFileSync(at('dist/_headers'), 'utf8') === fs.readFileSync(at('_headers'), 'utf8') &&
  /Content-Security-Policy:/.test(fs.readFileSync(at('dist/_headers'), 'utf8')));

// Fake, locally assembled values: none of these is a real credential.
const url = 'https://example-project.supabase.co';
const jwt = 'eyJ0ZXN0Ijp0cnVlfQ.' + Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url') + '.fake';
for (const [label, key] of [['sb_secret_ key', 'sb_secret_' + 'fake'], ['service_role string', 'service_role'], ['service_role JWT', jwt]]) {
  const r = build({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key });
  ok(label + ' is rejected', r.status !== 0 && /service_role|secret/.test(r.stderr));
}
const publishable = build({ SUPABASE_URL: url, SUPABASE_ANON_KEY: 'sb_publishable_' + 'fake' });
ok('publishable key reaches dist/config.runtime.js', publishable.status === 0 &&
  fs.readFileSync(at('dist/config.runtime.js'), 'utf8').includes('sb_publishable_fake'));

for (const name of ['_headers', 'site.webmanifest', 'robots.txt', 'sitemap.xml']) {
  const saved = fs.readFileSync(at(name));
  fs.rmSync(at(name));
  const r = build();
  ok('build fails without ' + name, r.status !== 0 && r.stderr.includes(name));
  fs.writeFileSync(at(name), saved);
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
