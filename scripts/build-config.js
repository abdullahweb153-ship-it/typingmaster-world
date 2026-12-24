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

/* Publish only the site itself: SQL, tests, documents and .git never reach dist/. */
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const name of fs.readdirSync(root)) {
  if (/\.html$/.test(name) || ['css', 'js', 'assets', 'sw.js', 'site.webmanifest', 'robots.txt', 'sitemap.xml', '_headers', 'config.js', 'config.runtime.js'].includes(name)) {
    fs.cpSync(path.join(root, name), path.join(dist, name), { recursive: true });
  }
}
fs.chmodSync(path.join(dist, 'config.runtime.js'), 0o644);
