// Front-end admin-security tests: loads the REAL admin.html + JS in a simulated browser (jsdom).
// The Supabase server is SIMULATED with the same rules that tests/admin_security_test.sql verified on real PostgreSQL.
// Usage: (in tests/) npm i jsdom@24 && node admin_security_frontend_test.js [project-dir]
const { JSDOM, ResourceLoader } = require('jsdom'); const fs = require('fs'), path = require('path'), { webcrypto } = require('crypto');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..')); const sleep = ms => new Promise(r => setTimeout(r, ms));
const USERS = () => ({ 'boss@test.com': { password: 'Secret123', isAdmin: true, id: 'u1' }, 'normal@test.com': { password: 'Secret123', isAdmin: false, id: 'u2' } });
const FAKE_LIB = `window.supabase={createClient:function(){var S=window.__srv;function denied(n){return{data:null,error:{message:'permission denied for function '+n}}}
 return{auth:{getSession:async()=>({data:{session:S.session?{user:S.session}:null}}),
  signInWithPassword:async(c)=>{var u=S.users[c.email];if(!u||u.password!==c.password)return{data:{},error:{message:'Invalid login credentials'}};S.session={id:u.id,email:c.email};return{data:{user:S.session},error:null}},
  signOut:async()=>{S.session=null;return{error:null}}},
 rpc:async(n,a)=>{S.calls.push(n);if(!S.session)return denied(n);var u=S.users[S.session.email];
  if(n==='tm_is_admin')return{data:!!u.isAdmin,error:null};
  if(['tm_publish_content','tm_admin_players','tm_admin_add'].indexOf(n)>=0){if(!u.isAdmin)return{data:null,error:{message:'Admins only.'}};return{data:n==='tm_admin_players'?[]:true,error:null}}
  return{data:null,error:{message:'unknown rpc'}}},
 from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})}}};`;
async function boot(o) { // o: {host, configured, srv, ls, ss}
  const base = 'https://' + o.host + '/';
  const loader = new (class extends ResourceLoader { fetch(url) { const p = url.replace(base, '');
    if (p === 'config.runtime.js') return Promise.resolve(Buffer.from(''));
    if (p === 'config.js') return Promise.resolve(Buffer.from(o.configured ? "window.TM_CONFIG={supabaseUrl:'https://abc.supabase.co',supabaseAnonKey:'anon'};" : "window.TM_CONFIG={supabaseUrl:'',supabaseAnonKey:''};"));
    if (p === 'js/vendor/supabase.js') return Promise.resolve(Buffer.from(FAKE_LIB));
    const f = path.join(ROOT, p.split('?')[0]); return fs.existsSync(f) ? Promise.resolve(fs.readFileSync(f)) : Promise.reject(new Error('404 ' + p)); } })();
  const html = fs.readFileSync(path.join(ROOT, 'admin.html'), 'utf8'); const errs = [];
  const dom = new JSDOM(html, { url: base + 'admin.html', runScripts: 'dangerously', resources: loader, pretendToBeVisual: true,
    beforeParse(w) { Object.defineProperty(w, 'crypto', { value: webcrypto }); w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.__srv = o.srv || { session: null, users: USERS(), calls: [] };
      Object.entries(o.ls || {}).forEach(([k, v]) => w.localStorage.setItem(k, v)); Object.entries(o.ss || {}).forEach(([k, v]) => w.sessionStorage.setItem(k, v));
      w.alert = () => {}; w.addEventListener('error', e => errs.push(e.message)); w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => ({}) }); } });
  await new Promise(r => dom.window.addEventListener('load', r)); await sleep(700); dom.errs = errs; return dom; }
const q = (d, s) => d.window.document.querySelector(s); const panelOpen = d => !!q(d, '.ad-side'); const loginShown = d => !!q(d, '#lg');
const fill = (d, id, v) => { q(d, id).value = v; }; const submit = async d => { q(d, '#lg').dispatchEvent(new d.window.Event('submit', { cancelable: true, bubbles: true })); await sleep(900); };
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '   <-- ' + (x || ''))); };
(async () => {
  const PUB = 'typingmaster.netlify.app';
  // F1/F2: public site, Supabase NOT configured (config.js empty)
  let d = await boot({ host: PUB, configured: false });
  const pw = q(d, '#lg-p') ? q(d, '#lg-p').value : '';
  ok('F1 public site, no Supabase config: no pre-filled password / default credentials in the login form', pw === '', 'form is pre-filled with password "' + pw + '" and username "' + (q(d, '#lg-u') && q(d, '#lg-u').value) + '"');
  if (q(d, '#lg')) await submit(d);
  ok('F2 public site, no Supabase config: a visitor cannot open the Admin Panel just by pressing the button', !panelOpen(d), 'Admin Panel OPENED for an anonymous visitor');
  // F3 guest, configured
  d = await boot({ host: PUB, configured: true });
  ok('S1/F3 guest opens admin.html (Supabase configured): panel is NOT shown, server sign-in form is', !panelOpen(d) && loginShown(d) && /Supabase/i.test(d.window.document.body.textContent));
  // F4 normal user
  fill(d, '#lg-u', 'normal@test.com'); fill(d, '#lg-p', 'Secret123'); await submit(d);
  ok('S2/F4 normal registered user signs in: panel is NOT shown', !panelOpen(d), 'panel opened for a normal user');
  ok('S2/F4 normal user: server session is closed again after the denial', d.window.__srv.session === null);
  // F5 admin
  d = await boot({ host: PUB, configured: true }); fill(d, '#lg-u', 'boss@test.com'); fill(d, '#lg-p', 'Secret123'); await submit(d);
  ok('S3/F5 authorized admin signs in: panel opens (online mode)', panelOpen(d) && /online/i.test(q(d, '.ad-top').textContent), 'panel did not open for admin');
  const adminSrv = d.window.__srv, adminLS = {}, adminSS = {}; for (let i = 0; i < d.window.localStorage.length; i++) { const k = d.window.localStorage.key(i); adminLS[k] = d.window.localStorage.getItem(k); } for (let i = 0; i < d.window.sessionStorage.length; i++) { const k = d.window.sessionStorage.key(i); adminSS[k] = d.window.sessionStorage.getItem(k); }
  // F10: admin revoked while panel is open
  adminSrv.users['boss@test.com'].isAdmin = false;
  if (d.window.TM.Admin.verify) await d.window.TM.Admin.verify(); else await sleep(300);
  ok('S3b admin rights removed on the server while the panel is open: panel closes at the next server check', !panelOpen(d), 'panel stays open although the server says "not admin"');
  // F5b reload still admin
  adminSrv.users['boss@test.com'].isAdmin = true; d = await boot({ host: PUB, configured: true, srv: adminSrv, ls: adminLS, ss: adminSS });
  ok('S3c admin reloads the page: panel opens again after the server re-checks the admin role', panelOpen(d));
  // F9 sign out + reopen
  q(d, '#ad-out').click(); await sleep(300);
  ok('S6a sign out: server session closed', adminSrv.session === null);
  const ss2 = {}; for (let i = 0; i < d.window.sessionStorage.length; i++) { const k = d.window.sessionStorage.key(i); ss2[k] = d.window.sessionStorage.getItem(k); }
  d = await boot({ host: PUB, configured: true, srv: adminSrv, ls: adminLS, ss: ss2 });
  ok('S6b after sign-out, reopening admin.html shows the sign-in form, not the panel', !panelOpen(d) && loginShown(d));
  // F6 forged LOCAL session (console / devtools) on a configured site
  const acc = { list: [{ name: 'hacker', salt: '00', hash: '00', role: 'owner', created: 1 }] };
  d = await boot({ host: PUB, configured: true, ls: { tm_admins: JSON.stringify(acc) }, ss: { tm_admin_session: JSON.stringify({ u: { name: 'hacker', role: 'owner', mode: 'local' }, tok: 'x', last: Date.now() }) } });
  ok('S4a visitor forges a local admin session in the browser console: panel is NOT shown', !panelOpen(d), 'panel OPENED from a forged sessionStorage/localStorage session');
  // F7 forged ONLINE session, server says guest
  d = await boot({ host: PUB, configured: true, ss: { tm_admin_session: JSON.stringify({ u: { name: 'boss@test.com', role: 'admin', mode: 'online' }, tok: 'x', last: Date.now() }) } });
  ok('S4b forged "online admin" session while the server has no signed-in user: panel is NOT shown', !panelOpen(d));
  // F8 forged online session while server session is a normal user
  const srv8 = { session: { id: 'u2', email: 'normal@test.com' }, users: USERS(), calls: [] };
  d = await boot({ host: PUB, configured: true, srv: srv8, ss: { tm_admin_session: JSON.stringify({ u: { name: 'boss@test.com', role: 'admin', mode: 'online' }, tok: 'x', last: Date.now() }) } });
  ok('S2b signed-in NORMAL user with a forged "online admin" session: panel is NOT shown', !panelOpen(d));
  // F11 offline feature kept on localhost
  d = await boot({ host: 'localhost', configured: false });
  ok('OFFLINE localhost without Supabase: local admin setup still available, password field empty', loginShown(d) && q(d, '#lg-p') && q(d, '#lg-p').value === '');
  // F12 no default credentials anywhere in shipped source
  let hit = []; (function walk(p) { for (const f of fs.readdirSync(p)) { const fp = path.join(p, f); if (/node_modules|vendor|tests|\.git$/.test(fp)) continue; if (fs.statSync(fp).isDirectory()) walk(fp); else if (/\.(js|html)$/.test(f) && /abdullah\.2007/.test(fs.readFileSync(fp, 'utf8'))) hit.push(path.relative(ROOT, fp)); } })(ROOT);
  ok('SRC no hard-coded default admin password in shipped files', hit.length === 0, hit.join(', '));
  // F13 console attempt to create a local admin on the public site
  d = await boot({ host: PUB, configured: false }); let rej = false; try { await d.window.TM.Admin.createAccount('hacker', 'Abcdef12', 'owner'); } catch (e) { rej = true; }
  ok('S4c public site: creating a local admin from the browser console is refused', rej, 'createAccount succeeded');
  d = await boot({ host: PUB, configured: true }); rej = false; try { await d.window.TM.Admin.login('x', 'y'); } catch (e) { rej = true; }
  ok('S4d Supabase site: local admin sign-in from the browser console is refused', rej);
  // F14 offline owner flow on localhost still works end-to-end
  d = await boot({ host: 'localhost', configured: false }); fill(d, '#lg-u', 'owner1'); fill(d, '#lg-p', 'Secret123'); fill(d, '#lg-p2', 'Secret123'); await submit(d);
  ok('OFFLINE localhost: owner can create their own admin account and open the panel', panelOpen(d));
  console.log('\nFRONT-END (simulated server): ' + pass + ' passed, ' + fail + ' failed'); process.exit(0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
