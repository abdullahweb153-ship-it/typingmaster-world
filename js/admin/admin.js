/* Admin Panel – authentication, layout, draft/publish workflow and a reusable list editor.
   SECURITY
   - No admin credentials exist in this code. The first admin account is created on first visit; passwords are stored only as
     PBKDF2-SHA256 hashes (150,000 rounds, random salt). Failed logins are rate-limited; sessions expire after 30 minutes idle.
   - Offline (LocalStorage) mode protects the panel in THIS browser only: anyone with full access to the device/browser storage
     could still change data. For real protection use the online mode (Supabase), where publishing is allowed only to users in
     the tm_admins table and is enforced on the server by row-level security.
   SECURITY HARDENING (admin-security fix)
   - The browser can never be the security boundary: every admin operation is enforced by the database (RLS + checked functions).
     This file only decides what to SHOW, and it re-asks the server ("tm_is_admin") on every load, every 30 s and before publishing.
   - Three modes: 'online' (Supabase configured: ONLY server-verified admins; local accounts and local sessions are refused),
     'local' (no Supabase AND opened from file:// or localhost: offline use on your own computer),
     'disabled' (no Supabase on a public website: the admin panel is switched off – nobody can create an admin there).
   - No default username/password exists anywhere in the code. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, $$ = TM.$$, I = TM.icon, esc = TM.esc, ls = TM.ls;
  var A = TM.Admin = { modules: [], user: null, online: false };
  var IDLE_MS = 30 * 60 * 1000;
  var LOGIN_FAIL_LIMIT = 2, LOGIN_LOCK_MS = 30000;
  function isLocalHost() { var h = location.hostname; return location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1'; }
  /* 'online' | 'local' | 'disabled' – decided only by configuration and by where the page is hosted, never by storage the visitor controls */
  A.mode = function () { return TM.Online.configured() ? 'online' : (isLocalHost() ? 'local' : 'disabled'); };

  /* ---------- accounts (local) ---------- */
  A.accounts = function () { return ls.get('tm_admins', { list: [] }); };
  A.saveAccounts = function (a) { ls.set('tm_admins', a); };
  A.log = function (action) { var l = ls.get('tm_admin_log', []); l.unshift({ at: Date.now(), by: A.user ? A.user.name : '?', action: action }); ls.set('tm_admin_log', l.slice(0, 300)); };
  A.checkLoginLock = function () {
    var lock = ls.get('tm_admin_lock', { fails: 0, until: 0 });
    if (lock.until > Date.now()) throw new Error('Too many failed attempts. Try again in ' + Math.ceil((lock.until - Date.now()) / 1000) + ' seconds.');
  };
  A.recordLoginFailure = function () {
    var lock = ls.get('tm_admin_lock', { fails: 0, until: 0 });
    lock.fails = (Number(lock.fails) || 0) + 1;
    if (lock.fails >= LOGIN_FAIL_LIMIT) {
      lock.until = Date.now() + LOGIN_LOCK_MS;
      lock.fails = 0;
      ls.set('tm_admin_lock', lock);
      return new Error('Too many failed attempts. Try again in 30 seconds.');
    }
    ls.set('tm_admin_lock', lock);
    return new Error('Wrong username or password.');
  };
  A.resetLoginFailures = function () { ls.set('tm_admin_lock', { fails: 0, until: 0 }); };
  function validPassword(p) { return typeof p === 'string' && p.length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p); }
  A.validPassword = validPassword;
  A.createAccount = async function (name, pass, role) {
    if (A.mode() !== 'local') throw new Error('Local admin accounts are disabled on this site. Use the online admin sign-in.');
    name = TM.valid.text(name, 3, 24); if (!name || !/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error('Username: 3–24 letters, numbers, dot, dash or underscore.');
    if (!validPassword(pass)) throw new Error('Password must have at least 8 characters, including a letter and a number.');
    var a = A.accounts(); if (a.list.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) throw new Error('That username already exists.');
    var h = await TM.hashPassword(pass); a.list.push({ name: name, salt: h.salt, hash: h.hash, role: role || 'admin', created: Date.now() }); A.saveAccounts(a); return name;
  };
  A.changePassword = async function (name, pass) {
    if (!validPassword(pass)) throw new Error('Password must have at least 8 characters, including a letter and a number.');
    var a = A.accounts(), acc = a.list.filter(function (x) { return x.name === name; })[0]; if (!acc) throw new Error('Account not found.');
    var h = await TM.hashPassword(pass); acc.salt = h.salt; acc.hash = h.hash; A.saveAccounts(a);
  };
  /* Security history: server table when online, this browser otherwise. Never blocks sign-in or sign-out. */
  A.security = function (event) {
    if (A.mode() === 'online') return Promise.resolve().then(function () { return TM.Online.securityRecord(event); }).catch(function () {});
    var l = ls.get('tm_security_log', []); l.unshift({ at: Date.now(), email: A.user ? A.user.name : '', event: event }); ls.set('tm_security_log', l.slice(0, 200));
    return Promise.resolve();
  };
  A.login = async function (name, pass) {
    if (A.mode() !== 'local') throw new Error('Local admin sign-in is disabled on this site. Use the online admin sign-in.');
    A.checkLoginLock();
    var acc = A.accounts().list.filter(function (x) { return x.name.toLowerCase() === String(name).trim().toLowerCase(); })[0];
    var ok = false; if (acc) { var h = await TM.hashPassword(String(pass), acc.salt); ok = h.hash === acc.hash; } else await TM.hashPassword('dummy-timing', '00112233445566778899aabbccddeeff');
    if (!ok) { A.security('failed'); throw A.recordLoginFailure(); }
    A.resetLoginFailures(); A.startSession({ name: acc.name, role: acc.role, mode: 'local' }); return acc;
  };
  A.startSession = function (u) { A.user = u; var tok = TM.randomToken(); sessionStorage.setItem('tm_admin_session', JSON.stringify({ u: u, tok: tok, last: Date.now() })); A.log('Signed in'); A.security('signed_in'); };
  A.restore = function () {
    try { var s = JSON.parse(sessionStorage.getItem('tm_admin_session') || 'null'); if (!s || !s.u || Date.now() - s.last > IDLE_MS) { sessionStorage.removeItem('tm_admin_session'); return null; }
      if (s.u.mode !== A.mode()) { sessionStorage.removeItem('tm_admin_session'); return null; }
      if (s.u.mode === 'local' && !A.accounts().list.some(function (x) { return x.name === s.u.name; })) return null; A.user = s.u; return s.u; } catch (e) { return null; }
  };
  A.touch = function () { try { var s = JSON.parse(sessionStorage.getItem('tm_admin_session') || 'null'); if (s) { s.last = Date.now(); sessionStorage.setItem('tm_admin_session', JSON.stringify(s)); } } catch (e) { /* ignore */ } };
  A.logout = function () { var recorded = A.security('signed_out'); A.log('Signed out'); sessionStorage.removeItem('tm_admin_session'); A.user = null; A.online = false;
    recorded.then(function () { return TM.Online.configured() ? TM.Online.signOut() : null; }).catch(function () {}).then(function () { location.reload(); }); };
  /* Ask the SERVER whether this account is (still) an admin. Fails closed: any error means "not admin". */
  A.lockOut = function (msg) { sessionStorage.removeItem('tm_admin_session'); A.user = null; A.online = false; try { alert(msg); } catch (e) { /* ignore */ } loginView(); };
  A.verify = async function () {
    if (A.mode() !== 'online') return true;
    var ok = false; try { await TM.Online.ready(); ok = !!TM.Online.user() && (await TM.Online.isAdmin()) === true; } catch (e) { ok = false; }
    if (!ok) A.lockOut('Your admin access is no longer valid. Please sign in again.'); return ok;
  };
  A.guard = function () { if (!A.restore()) { location.reload(); throw new Error('Session expired'); } A.touch(); };

  /* ---------- draft / publish ---------- */
  A.draft = function () { var d = ls.get('tm_content_draft', null); return d || TM.clone(TM.content()); };
  A.saveDraft = function (d, what) { A.guard(); ls.set('tm_content_draft', d); if (what) A.log('Edited: ' + what); A.markDirty(); };
  A.isDirty = function () { var d = ls.get('tm_content_draft', null), p = ls.get('tm_content_published', null); return !!d && JSON.stringify(d) !== JSON.stringify(p ? p.data : TM.content()); };
  A.markDirty = function () { var b = $('#ad-pub'); if (b) { var dirty = A.isDirty(); b.disabled = !dirty; $('#ad-state').innerHTML = dirty ? '<span class="badge no" style="color:var(--warn)">' + I('pen') + ' Unpublished changes</span>' : '<span class="badge">' + I('check') + ' Published</span>'; } };
  A.publish = async function () {
    A.guard(); if (A.mode() === 'online' && !(await A.verify())) throw new Error('Admin access required.');
    var d = A.draft(); var at = new Date().toISOString();
    if (A.online) { await TM.Online.publishContent(d); }
    ls.set('tm_content_published', { data: d, at: at, by: A.user.name }); TM.resetContentCache(); A.log('Published content'); A.markDirty();
  };
  A.discard = function () { ls.del('tm_content_draft'); A.log('Discarded draft'); A.markDirty(); };

  /* ---------- reusable list editor ---------- */
  /* opts: { el, title, items(), save(items), fields:[{k,label,type,opts,req,min,max,help,typeable}], blank() , preview(item) } */
  A.listEditor = function (o) {
    var page = 0, per = 15, q = '';
    function draw() {
      var items = o.items(), filtered = items.map(function (it, i) { return { it: it, i: i }; }).filter(function (r) { return !q || JSON.stringify(r.it).toLowerCase().indexOf(q) >= 0; });
      var pages = Math.max(1, Math.ceil(filtered.length / per)); page = Math.min(page, pages - 1);
      o.el.innerHTML = '<div class="row" style="margin-bottom:10px"><b>' + esc(o.title) + '</b><span class="badge no">' + items.length + '</span><span style="flex:1"></span>' +
        '<input type="text" class="le-q" placeholder="Search…" style="max-width:200px" value="' + esc(q) + '"><button class="btn sm primary le-add">' + I('plus') + ' Add</button>' + (o.bulk ? '<button class="btn sm le-bulk">' + I('list') + ' Bulk add</button>' : '') + '</div>' +
        '<div style="overflow:auto"><table class="t"><tr><th>#</th>' + o.fields.filter(function (f) { return !f.hideInTable; }).map(function (f) { return '<th>' + esc(f.label) + '</th>'; }).join('') + '<th></th></tr>' +
        filtered.slice(page * per, page * per + per).map(function (r) { return '<tr><td class="muted">' + (r.i + 1) + '</td>' + o.fields.filter(function (f) { return !f.hideInTable; }).map(function (f) { var v = r.it[f.k]; return '<td>' + (f.type === 'bool' ? (v !== false ? I('check') : '–') : f.render ? f.render(v, r.it) : esc(String(v == null ? '' : v)).slice(0, 90) + (String(v || '').length > 90 ? '…' : '')) + '</td>'; }).join('') +
          '<td style="white-space:nowrap"><button class="btn sm" data-ed="' + r.i + '" title="Edit">' + I('pen') + '</button> <button class="btn sm danger" data-rm="' + r.i + '" title="Delete">' + I('trash') + '</button></td></tr>'; }).join('') + '</table></div>' +
        (pages > 1 ? '<div class="row" style="margin-top:8px"><button class="btn sm le-prev"' + (page ? '' : ' disabled') + '>' + I('chevron-left') + '</button><span class="small muted">Page ' + (page + 1) + ' / ' + pages + '</span><button class="btn sm le-next"' + (page < pages - 1 ? '' : ' disabled') + '>' + I('chevron-right') + '</button></div>' : '');
      $('.le-q', o.el).oninput = function () { q = this.value.toLowerCase(); page = 0; draw(); var i = $('.le-q', o.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
      $('.le-add', o.el).onclick = function () { form(null); };
      if ($('.le-bulk', o.el)) $('.le-bulk', o.el).onclick = bulk;
      if ($('.le-prev', o.el)) $('.le-prev', o.el).onclick = function () { page--; draw(); }; if ($('.le-next', o.el)) $('.le-next', o.el).onclick = function () { page++; draw(); };
      $$('[data-ed]', o.el).forEach(function (b) { b.onclick = function () { form(Number(b.getAttribute('data-ed'))); }; });
      $$('[data-rm]', o.el).forEach(function (b) { b.onclick = function () { var i = Number(b.getAttribute('data-rm')); TM.confirm('Delete this item?', function () { var it = o.items(); if (o.minItems && it.length <= o.minItems) return TM.toast('At least ' + o.minItems + ' item(s) must remain.', 'bad'); it.splice(i, 1); o.save(it, 'deleted from ' + o.title); draw(); }); }; });
    }
    function form(idx) {
      var item = idx == null ? (o.blank ? o.blank() : {}) : TM.clone(o.items()[idx]);
      var b = TM.modal('<h2>' + I(idx == null ? 'plus' : 'pen') + ' ' + (idx == null ? 'Add' : 'Edit') + ' – ' + esc(o.title) + '</h2><form class="grid le-f" style="gap:10px">' + o.fields.map(function (f) {
        var v = item[f.k] == null ? '' : item[f.k], id = 'le-' + f.k;
        var inp = f.type === 'textarea' ? '<textarea id="' + id + '" rows="5">' + esc(v) + '</textarea>' : f.type === 'select' ? '<select id="' + id + '">' + f.opts.map(function (op) { var val = op[0] != null ? op[0] : op; return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(op[1] || op) + '</option>'; }).join('') + '</select>'
          : f.type === 'bool' ? '<input type="checkbox" id="' + id + '"' + (v !== false ? ' checked' : '') + ' style="width:auto">' : f.type === 'color' ? '<input type="color" id="' + id + '" value="' + esc(v || '#3fd2ff') + '">'
          : '<input type="' + (f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text') + '" id="' + id + '" value="' + esc(v) + '"' + (f.type === 'number' ? ' step="any"' : '') + '>';
        return '<label class="f">' + esc(f.label) + (f.help ? ' <small class="muted">' + esc(f.help) + '</small>' : '') + inp + '</label>';
      }).join('') + '<p class="small le-err" style="color:var(--bad)"></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">' + I('floppy-disk') + ' Save</button></div></form>');
      b.querySelector('.le-f').onsubmit = function (e) {
        e.preventDefault(); var out = TM.clone(item), err = null;
        o.fields.forEach(function (f) {
          if (err) return; var el = b.querySelector('#le-' + f.k), v = f.type === 'bool' ? el.checked : el.value;
          if (f.type === 'number') { v = TM.valid.num(v, f.min != null ? f.min : -1e9, f.max != null ? f.max : 1e9); if (v == null) err = f.label + ' must be a number' + (f.min != null ? ' between ' + f.min + ' and ' + f.max : '') + '.'; }
          else if (f.type === 'text' || f.type === 'textarea' || !f.type) { if (v === '' && !f.req) v = ''; else { v = TM.valid.text(v, f.minLen || 1, f.maxLen || 2000); if (v == null) err = f.label + ' is required (' + (f.minLen || 1) + '–' + (f.maxLen || 2000) + ' characters).'; } if (!err && v && f.typeable && !TM.valid.typeable(v)) err = f.label + ' may only contain normal keyboard characters (no emoji or curly quotes).'; if (!err && v && f.pattern && !f.pattern.test(v)) err = f.label + ': ' + (f.patternMsg || 'invalid format') + '.'; }
          else if (f.type === 'color') { v = TM.valid.color(v); if (!v) err = f.label + ' must be a colour like #3fd2ff.'; }
          else if (f.type === 'date') { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) err = f.label + ' must be a date.'; }
          if (!err && f.check) { var m = f.check(v, out, idx); if (m) err = m; }
          out[f.k] = v;
        });
        if (err) { b.querySelector('.le-err').textContent = err; return; }
        var items = o.items(); if (idx == null) items.push(out); else items[idx] = out; o.save(items, (idx == null ? 'added to ' : 'edited in ') + o.title); TM.closeModal(); draw();
      };
    }
    function bulk() {
      var b = TM.modal('<h2>' + I('list') + ' Bulk add – ' + esc(o.title) + '</h2><p class="small muted">One item per line. Invalid lines are skipped.</p><textarea id="bk" rows="10"></textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="bk-ok">Add</button></div>');
      b.querySelector('#bk-ok').onclick = function () { var r = o.bulk(b.querySelector('#bk').value.split('\n')); TM.closeModal(); TM.toast(I('check') + ' Added ' + r.added + ', skipped ' + r.skipped, 'good'); draw(); };
    }
    draw(); return { redraw: draw };
  };

  /* ---------- shell ---------- */
  A.register = function (m) { A.modules.push(m); };
  A.shell = function () {
    if (A.mode() === 'online' && !A.online) throw new Error('Admin access is verified by the server first.');
    if (A.mode() === 'disabled') throw new Error('The admin panel is disabled on this site.');
    document.body.innerHTML = '<div class="ad"><aside class="ad-side"><a class="brand" href="index.html" title="Back to the game"><span class="logo">' + I('user-shield') + '</span><span>ADMIN</span></a>' +
      '<nav>' + A.modules.map(function (m, i) { return '<button data-m="' + i + '">' + I(m.icon) + '<span>' + (i + 1) + '. ' + esc(m.title) + '</span></button>'; }).join('') + '</nav></aside>' +
      '<div class="ad-main"><header class="ad-top"><h2 id="ad-title"></h2><span style="flex:1"></span><span id="ad-state"></span><button class="btn sm" id="ad-discard">' + I('rotate-right') + ' Discard draft</button>' +
      '<button class="btn sm primary" id="ad-pub">' + I('upload') + ' Publish</button><span class="chip">' + I(A.online ? 'globe' : 'user-shield') + ' ' + esc(A.user.name) + (A.online ? ' (online)' : ' (this browser)') + '</span>' +
      '<a class="btn sm" href="index.html" target="_blank">' + I('gamepad') + ' Open game</a><button class="btn sm" id="ad-out">' + I('right-from-bracket') + ' Sign out</button></header><div id="ad-body"></div></div></div><div id="modal" role="dialog" aria-modal="true"></div><div id="toasts"></div>';
    $$('[data-m]').forEach(function (b) { b.onclick = function () { A.open(Number(b.getAttribute('data-m'))); }; });
    $('#ad-out').onclick = A.logout;
    $('#ad-pub').onclick = function () { var bt = this; bt.disabled = true; A.publish().then(function () { TM.toast(I('check') + ' Published! Players get the new content next time the game loads.', 'good', 4500); }).catch(function (e) { TM.toast(esc(e.message), 'bad'); A.markDirty(); }); };
    $('#ad-discard').onclick = function () { TM.confirm('Discard all unpublished changes?', function () { A.discard(); A.open(A.cur || 0); }); };
    ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { A.touch(); }, true); });
    setInterval(function () { if (!A.restore()) { alert('Your admin session expired. Please sign in again.'); location.reload(); } else A.verify(); }, 30000);
    A.markDirty(); var h = Number((location.hash || '').replace('#m', '')); A.open(isFinite(h) && h > 0 && h <= A.modules.length ? h - 1 : 0);
  };
  A.open = function (i) {
    A.guard(); A.cur = i; var m = A.modules[i]; $$('[data-m]').forEach(function (b) { b.classList.toggle('on', Number(b.getAttribute('data-m')) === i); });
    $('#ad-title').innerHTML = I(m.icon) + ' ' + esc(m.title); var body = $('#ad-body'); body.innerHTML = ''; window.scrollTo(0, 0);
    try { history.replaceState(null, '', '#m' + (i + 1)); } catch (e) { /* ignore */ }
    m.render(body);
  };
  A.panel = function (title, icon, inner) { return '<div class="panel" style="margin-bottom:16px"><h2>' + I(icon || 'sliders') + ' ' + esc(title) + '</h2>' + inner + '</div>'; };
  A.num = function (id, label, v, min, max, step, help) { return '<label class="f">' + esc(label) + (help ? ' <small class="muted">' + esc(help) + '</small>' : '') + '<input type="number" id="' + id + '" value="' + v + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '"></label>'; };
  A.readNum = function (id, label, min, max) { var v = TM.valid.num($('#' + id).value, min, max); if (v == null) throw new Error(label + ' must be between ' + min + ' and ' + max + '.'); return v; };

  /* ---------- login screens ---------- */
  function loginView() {
    var first = !A.accounts().list.length, online = A.mode() === 'online';
    if (A.mode() === 'disabled') {
      document.body.innerHTML = '<div class="ad-login"><div class="panel" style="width:min(460px,100%)"><div class="brand" style="margin-bottom:14px"><span class="logo">' + I('user-shield') + '</span><span>TYPING MASTER · ADMIN</span></div>' +
        '<h2>' + I('lock') + ' Admin panel is switched off</h2><p class="small muted">This website is not connected to its online database, so there is no secure way to sign in as an admin. The site owner must set SUPABASE_URL and SUPABASE_ANON_KEY in Netlify (see README).</p>' +
        '<p class="small" style="margin-top:12px"><a href="index.html">' + I('arrow-left') + ' Back to the game</a></p></div></div><div id="modal"></div><div id="toasts"></div>'; return;
    }
    document.body.innerHTML = '<div class="ad-login"><div class="panel" style="width:min(460px,100%)"><div class="brand" style="margin-bottom:14px"><span class="logo">' + I('user-shield') + '</span><span>TYPING MASTER · ADMIN</span></div>' +
      (online ? '<h2>' + I('globe') + ' Admin sign in (online)</h2><p class="small muted">Use your Supabase account. Only accounts listed in <code>tm_admins</code> can open the panel; publishing is checked on the server.</p>' +
        '<form id="lg" class="grid" style="gap:10px"><input type="email" id="lg-u" placeholder="E-mail" required autofocus><input type="password" id="lg-p" placeholder="Password" required><button class="btn primary">' + I('right-to-bracket') + ' Sign in</button><p id="lg-e" class="small" style="color:var(--bad)"></p></form>'
      : first ? '<h2>' + I('user-plus') + ' Create the first admin account</h2><p class="small muted">No admin exists in this browser yet. Choose your own username and a strong password (8+ characters, with a letter and a number). Only a secure hash is stored, in this browser.</p>' +
        '<form id="lg" class="grid" style="gap:10px"><input type="text" id="lg-u" placeholder="Choose a username" autocomplete="username" required autofocus><input type="password" id="lg-p" placeholder="Choose a password" autocomplete="new-password" required><input type="password" id="lg-p2" placeholder="Repeat password" autocomplete="new-password" required><button class="btn primary">' + I('user-plus') + ' Create admin & sign in</button><p id="lg-e" class="small" style="color:var(--bad)"></p></form>'
      : '<h2>' + I('lock') + ' Admin sign in</h2><form id="lg" class="grid" style="gap:10px"><input type="text" id="lg-u" placeholder="Username" autocomplete="username" required autofocus><input type="password" id="lg-p" placeholder="Password" autocomplete="current-password" required><button class="btn primary">' + I('right-to-bracket') + ' Sign in</button><p id="lg-e" class="small" style="color:var(--bad)"></p></form>') +
      '<div class="notice small" style="margin-top:12px">' + I('shield-halved') + (online ? ' Online mode: admin rights are checked by the server.' : ' Offline mode: the admin panel and its content are stored in <b>this browser</b>. Hiding the Admin button is not used as security – the panel itself requires this login. For a shared website, enable the online mode (README).') + '</div>' +
      '<p class="small" style="margin-top:12px"><a href="index.html">' + I('arrow-left') + ' Back to the game</a></p></div></div><div id="modal"></div><div id="toasts"></div>';
    var err = $('#lg-e');
    $('#lg').onsubmit = async function (e) {
      e.preventDefault(); err.textContent = ''; var bt = this.querySelector('button'); bt.disabled = true;
      try {
        A.checkLoginLock();
        if (online) {
          try { await TM.Online.signIn($('#lg-u').value, $('#lg-p').value); }
          catch (authError) {
            if (/invalid login credentials/i.test(authError.message)) throw A.recordLoginFailure();
            throw authError;
          }
          A.resetLoginFailures();
          if (!(await TM.Online.isAdmin())) { await A.security('signed_in'); await TM.Online.signOut(); throw new Error('This account is not an admin.'); }
          A.online = true; A.startSession({ name: TM.Online.user().email, role: 'admin', mode: 'online' });
        } else if (first) {
          if ($('#lg-p').value !== $('#lg-p2').value) throw new Error('The passwords do not match.');
          var n = await A.createAccount($('#lg-u').value, $('#lg-p').value, 'owner'); A.startSession({ name: n, role: 'owner', mode: 'local' }); A.log('Created first admin account');
        } else await A.login($('#lg-u').value, $('#lg-p').value);
        A.shell();
      } catch (ex) { err.textContent = ex.message; bt.disabled = false; }
    };
  }
  A.boot = function () {
    TM.applyThemeAdmin();
    var mode = A.mode();
    if (mode === 'disabled') { sessionStorage.removeItem('tm_admin_session'); loginView(); return; }
    var u = A.restore();   /* accepts only a session created in the same mode the site is in now */
    if (mode === 'online') {
      if (!u) { loginView(); return; }
      /* a stored session proves nothing: the SERVER must confirm admin rights before anything is drawn */
      TM.Online.ready().then(function () { return TM.Online.user() ? TM.Online.isAdmin() : false; })
        .then(function (ok) { if (ok === true) { A.online = true; A.shell(); } else { sessionStorage.removeItem('tm_admin_session'); loginView(); } })
        .catch(function () { sessionStorage.removeItem('tm_admin_session'); loginView(); });
      return;
    }
    if (u) A.shell(); else loginView();
  };
  TM.applyThemeAdmin = function () { var c = TM.content(), th = c.themes.filter(function (t) { return t.id === c.settings.defaultTheme; })[0] || c.themes[0]; Object.keys(th.colors).forEach(function (k) { document.documentElement.style.setProperty('--' + k, th.colors[k]); }); };
})(window.TM);
