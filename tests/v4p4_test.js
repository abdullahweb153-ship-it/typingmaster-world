// Cloud backup encryption and Urdu translation. Needs jsdom.
const fs = require('fs'), assert = require('assert'), { JSDOM } = require('jsdom');
const dom = new JSDOM('<body><button>Start</button><div id="typed">Start</div></body>', { runScripts: 'outside-only' });
const w = dom.window;
Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto });
w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
let lang = 'en';
w.TM = { Feat: {}, $: () => null, $$: () => [] };
w.eval(fs.readFileSync(__dirname + '/../js/features/cloud.js', 'utf8'));
const F = w.TM.Feat;
(async () => {
  const src = { app: 'Typing Master', kind: 'player-backup', players: { abc: { name: 'علی', secret: 'x'.repeat(100000) } } };
  const env = await F.encryptBackup(src, 'correct horse battery');
  assert(!JSON.stringify(env).includes('علی') && env.players && Object.keys(env.players).length === 0);
  assert.strictEqual(JSON.stringify(await F.decryptBackup(env, 'correct horse battery')), JSON.stringify(src));
  await assert.rejects(F.decryptBackup(env, 'wrong passphrase'), /Wrong passphrase/);
  await assert.rejects(F.decryptBackup({ ...env, data: 'AAAA' + env.data.slice(4) }, 'correct horse battery'));
  await assert.rejects(F.encryptBackup(src, 'short'), /10 characters/);
  assert.strictEqual(await F.decryptBackup(src, ''), src);
  console.log('PASS encryption (round trip, no plaintext, wrong key, tamper, short passphrase, legacy)');

  // translation: run the real translate function from tools.js
  const t = fs.readFileSync(__dirname + '/../js/features/tools.js', 'utf8');
  const code = t.slice(t.indexOf('var UR = {'), t.indexOf('F.translate = translateMenu;'));
  w.F = { a11y: () => ({ language: lang }) };
  w.eval(code + 'window.tr = translateMenu;');
  const b = w.document.querySelector('button');
  lang = 'ur'; w.tr(); assert.strictEqual(b.textContent, 'شروع کریں');
  assert.strictEqual(w.document.querySelector('#typed').textContent, 'Start');
  lang = 'en'; w.tr(); assert.strictEqual(b.textContent, 'Start');
  console.log('PASS Urdu translate, restore, typing text untouched');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
