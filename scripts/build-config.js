#!/usr/bin/env node
/* Build-time injection of the public Supabase client settings.
 * Reads Netlify environment variables, or a local .env file for development.
 * Never accepts Supabase service_role / sb_secret credentials.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || Object.prototype.hasOwnProperty.call(process.env, m[1])) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
}

loadDotEnv(path.join(root, '.env'));
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_ANON_KEY || '').trim();
if (!!url !== !!key) {
  throw new Error('Set both SUPABASE_URL and SUPABASE_ANON_KEY, or leave both empty for offline mode.');
}
if (url && !/^https:\/\/[A-Za-z0-9.-]+\.supabase\.co\/?$/.test(url)) {
  throw new Error('SUPABASE_URL must be your HTTPS Supabase project URL.');
}
if (/^(sb_secret_|service_role)/i.test(key)) {
  throw new Error('A Supabase secret/service_role key was supplied. Use only the publishable/anon key in the browser.');
}
// Also reject legacy JWT-format service_role keys by inspecting their role claim.
if (key.startsWith('eyJ')) {
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    if (payload.role === 'service_role') throw new Error('A service_role key was supplied. Do not expose it in frontend code.');
  } catch (e) {
    if (/service_role/.test(e.message)) throw e;
  }
}
const config = { supabaseUrl: url, supabaseAnonKey: key };
const output = '/* Generated during build. Do not edit or commit real credentials. */\nwindow.TM_CONFIG = ' + JSON.stringify(config) + ';\n';
fs.writeFileSync(path.join(root, 'config.runtime.js'), output, { mode: 0o600 });
console.log(url ? 'Supabase public client configuration generated.' : 'No Supabase environment variables set; offline mode will be used.');

/* Publish only the site itself. Everything in dist/ must be allowed here: SQL, tests,
 * documents, audit reports, private configuration and .git never reach it.
 * A new page or root file must be added to PUBLIC_FILES. */
const PUBLIC_FILES = [
  'index.html', 'admin.html', 'verify.html', 'english-typing-learning.html', 'finger-placement-guide.html',
  'touch-typing-lessons.html', 'typing-practice.html', 'typing-racing.html', 'typing-speed-test.html',
  'word-rain-game.html',
  'sw.js', 'config.js', 'config.runtime.js', '_headers', 'site.webmanifest', 'robots.txt', 'sitemap.xml'
];
const LICENSE = /^(LICENSE-[A-Za-z0-9]+|[A-Za-z0-9]+\.LICENSE)\.txt$/;
const PUBLIC_DIRS = {
  css: (name) => /\.css$/.test(name),
  js: (name) => /\.js$/.test(name) || LICENSE.test(name),
  assets: (name) => /\.(png|jpe?g|webp|svg|ico|woff2|ttf|otf)$/.test(name) || LICENSE.test(name)
};

/* Fail the build rather than deploy a site without its headers or pages.
 * lstat: a symlink could point at a private file, so it does not count. */
for (const name of PUBLIC_FILES) {
  const stat = fs.lstatSync(path.join(root, name), { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) throw new Error('Required site file is missing or not a regular file: ' + name);
}
for (const dir of Object.keys(PUBLIC_DIRS)) {
  const stat = fs.lstatSync(path.join(root, dir), { throwIfNoEntry: false });
  if (!stat || !stat.isDirectory()) throw new Error('Required site folder is missing: ' + dir);
}

const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);

function publish(rel) {
  const target = path.join(dist, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, rel), target);
}

function publishDir(rel, allowed) {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const child = rel + '/' + entry.name;
    const hidden = entry.name.startsWith('.');
    if (!hidden && entry.isDirectory()) publishDir(child, allowed);
    else if (!hidden && entry.isFile() && allowed(entry.name)) publish(child);
    else console.warn('Not published: ' + child);
  }
}

PUBLIC_FILES.forEach(publish);
for (const [dir, allowed] of Object.entries(PUBLIC_DIRS)) publishDir(dir, allowed);
fs.chmodSync(path.join(dist, 'config.runtime.js'), 0o644);
