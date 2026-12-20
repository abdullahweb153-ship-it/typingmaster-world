/* Test double for supabase-js v2 (only the calls Math Master uses). Data lives in localStorage key __fakesb. */
(function () {
  var KEY = '__fakesb';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function store(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  var D = load() || { tables: { game_settings: [{ id: 'main', config: {}, updated_at: null }], admin_users: [{ user_id: 'u-admin' }], scores: [], questions: [], profiles: [], game_sessions: [], game_results: [], notifications: [], player_progress: [], reward_transactions: [], settings_versions: [] },
    users: [{ id: 'u-admin', email: 'admin@test.com', password: 'secret123' }, { id: 'u-plain', email: 'plain@test.com', password: 'secret123' }], session: null, storage: [], failStorage: false };
  store(D);
  window.__fake = { data: function () { return load(); }, set: function (fn) { var d = load(); fn(d); store(d); } };
  function Q(table) { this.t = table; this.op = 'select'; this.f = []; this.ord = null; this.lim = null; this.single = false; }
  Q.prototype.select = function () { if (this.op === 'select') { this.op = 'select'; } return this; };
  Q.prototype.eq = function (k, v) { this.f.push([k, v]); return this; };
  Q.prototype.ilike = function (k, v) { (this.il = this.il || []).push([k, v]); return this; };
  Q.prototype.order = function (k, o) { this.ord = [k, o && o.ascending === false]; (this.ords = this.ords || []).push(this.ord); return this; };
  Q.prototype.limit = function (n) { this.lim = n; return this; };
  Q.prototype.maybeSingle = function () { this.single = true; return this; };
  Q.prototype.insert = function (rows) { this.op = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; };
  Q.prototype.upsert = function (row, o) { this.op = 'upsert'; this.rows = [row]; this.key = (o && o.onConflict) || 'id'; return this; };
  Q.prototype.update = function (p) { this.op = 'update'; this.patch = p; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.then = function (res, rej) { return Promise.resolve().then(this.run.bind(this)).then(res, rej); };
  Q.prototype.run = function () {
    var d0 = load();
    if (d0.bridge && (d0.bridgeTables || []).indexOf(this.t) >= 0) {   // real Postgres + real RLS through the test bridge
      var me0 = this;
      return fetch(d0.bridge + '/table', { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': d0.session ? d0.session.user.id : '' },
        body: JSON.stringify({ t: this.t, op: this.op, f: this.f, il: this.il || [], ord: this.ords || [], lim: this.lim, patch: this.patch, rows: this.rows }) })
        .then(function (r) { return r.json().then(function (b) { return r.ok ? { data: me0.single ? (b[0] || null) : b, error: null } : { data: null, error: b }; }); });
    }
    var d = load(), rows = d.tables[this.t], self = this, authed = !!d.session, admin = authed && d.tables.admin_users.some(function (a) { return a.user_id === d.session.user.id; });
    if (!rows) { return { data: null, error: { message: 'relation "' + this.t + '" does not exist' } }; }
    var match = function (r) { return self.f.every(function (f) { return String(r[f[0]]) === String(f[1]); }); };
    var deny = { data: null, error: { message: 'new row violates row-level security policy (42501)' } };
    var own = ['profiles', 'game_results', 'notifications', 'player_progress', 'game_sessions'].indexOf(this.t) >= 0, me = authed && d.session.user.id;
    if (own && !admin && !authed) { return deny; }
    if (own && this.op !== 'select' && !admin) { var bad = rows.filter(match).some(function (r) { return (r.user_id || r.id) !== me; }) || (self.rows || []).some(function (r) { return (r.user_id || r.id) !== me; }); if (bad) { return deny; } }
    if (this.op === 'select') {
      var out = rows.filter(match);
      if (own && !admin) { out = out.filter(function (r) { return (r.user_id || r.id) === me; }); }
      if (this.t === 'admin_users') { out = out.filter(function (r) { return authed && r.user_id === d.session.user.id; }); }
      if (this.t === 'questions' && !admin) { out = out.filter(function (r) { return r.enabled; }); }
      if (this.t === 'game_settings' && !role(d)) { out = out.filter(function (r) { return r.id === 'main'; }); }
      if (this.t === 'settings_versions' && !role(d)) { return deny; }
      if (this.ord) { var k = this.ord[0], desc = this.ord[1]; out.sort(function (a, b) { return (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (desc ? -1 : 1); }); }
      if (this.lim) { out = out.slice(0, this.lim); }
      return { data: this.single ? (out[0] || null) : out, error: null };
    }
    if (this.op === 'insert' && this.t === 'scores') { /* anon allowed */ } else if (own && this.t !== 'game_results') { /* checked above */ } else if (!admin) { return deny; }
    if (this.t === 'profiles' && this.op === 'update' && ['xp', 'coins', 'status', 'role'].some(function (k) { return k in self.patch; })) { return { data: null, error: { message: 'permission denied for table profiles' } }; }
    if (this.op === 'insert') { this.rows.forEach(function (r) { rows.push(Object.assign({ id: self.t === 'scores' ? rows.length + 1 : 'q' + Math.random().toString(36).slice(2, 9), created_at: new Date().toISOString(), enabled: true }, r)); }); }
    if (this.op === 'upsert') { var r0 = this.rows[0], kk = this.key || 'id', ex = rows.filter(function (r) { return r[kk] === r0[kk]; })[0]; if (ex) { Object.assign(ex, r0); } else { rows.push(r0); } }
    if (this.op === 'update') { rows.filter(match).forEach(function (r) { Object.assign(r, self.patch); }); }
    if (this.op === 'delete') { d.tables[this.t] = rows.filter(function (r) { return !match(r); }); }
    store(d); window.__fakeWrites = (window.__fakeWrites || 0) + 1;
    return { data: null, error: null };
  };
  function lvl(x) { var l = 1, n = 100; while (x >= n) { x -= n; l++; n = 100 + (l - 1) * 60; } return l; }
  var listeners = [];
  function newUser(d, email, password, meta) {
    var id = 'u-' + Math.random().toString(36).slice(2, 10), base = String((meta && meta.username) || 'player').replace(/[^A-Za-z0-9_]/g, '').slice(0, 12) || 'player', name = base, n = 0;
    while (d.tables.profiles.some(function (p) { return p.username.toLowerCase() === name.toLowerCase(); })) { n++; name = base + n; }
    d.users.push({ id: id, email: email, password: password, confirmed: !d.requireConfirm });
    d.tables.profiles.push({ id: id, username: name, display_name: (meta && meta.display_name) || name, avatar: {}, role: 'player', status: 'active', is_public: true, xp: 0, coins: 0, games: 0, answered: 0, correct: 0, best_score: 0, last_daily: null, daily_streak: 0 });
    return id;
  }
  function role(d) { var me = d.session && d.session.user.id; if (!me) { return null; } if (d.tables.admin_users.some(function (a) { return a.user_id === me; })) { return 'admin'; } return (d.staff || {})[me] || null; }
  function setRow(d, id, cfg) { var r = d.tables.game_settings.filter(function (x) { return x.id === id; })[0]; if (!r) { r = { id: id }; d.tables.game_settings.push(r); } r.config = JSON.parse(JSON.stringify(cfg)); r.updated_at = new Date().toISOString(); }
  var RPC = {
    staff_role: function (d) { if (d.noStaffFn) { return { error: { message: 'Could not find the function public.staff_role' } }; } return { data: role(d) }; },
    save_settings_draft: function (d, a) { if (!role(d)) { return { error: { message: 'Staff only.' } }; } setRow(d, 'draft', a.p_config); return { data: new Date().toISOString() }; },
    publish_settings: function (d, a) {
      if (role(d) !== 'admin') { return { error: { message: 'Only admins can publish. Save a draft and ask an admin.' } }; }
      var c = a.p_config || d.tables.game_settings.filter(function (x) { return x.id === 'draft'; })[0].config;
      setRow(d, 'main', c); setRow(d, 'draft', c); d.tables.settings_versions = d.tables.settings_versions || [];
      var v = { id: d.tables.settings_versions.length + 1, config: JSON.parse(JSON.stringify(c)), note: a.p_note || '', created_at: new Date().toISOString() };
      d.tables.settings_versions.push(v); return { data: { version: v.id, published_at: v.created_at } };
    },
    restore_settings_version: function (d, a) { if (!role(d)) { return { error: { message: 'Staff only.' } }; } var v = (d.tables.settings_versions || []).filter(function (x) { return x.id === a.p_version; })[0]; if (!v) { return { error: { message: 'Version not found.' } }; } setRow(d, 'draft', v.config); return { data: v.config }; },
    start_session: function (d, a) {
      var me = d.session && d.session.user.id; if (!me) { return { error: { message: 'permission denied for function start_session' } }; }
      var p = d.tables.profiles.filter(function (x) { return x.id === me; })[0]; if (p.status !== 'active') { return { error: { message: 'This account is suspended.' } }; }
      var id = 's-' + Math.random().toString(36).slice(2, 10); d.tables.game_sessions.push({ id: id, user_id: me, mode: a.p_mode, difficulty: a.p_difficulty, status: 'open', started_at: Date.now() - (d.sessionAge || 0) });
      return { data: id };
    },
    submit_result: function (d, a) {
      var me = d.session && d.session.user.id, s = d.tables.game_sessions.filter(function (x) { return x.id === a.p_session; })[0];
      if (!s || s.user_id !== me) { return { error: { message: 'Game session not found.' } }; }
      if (s.status !== 'open') { return { error: { message: 'This game was already submitted.' } }; }
      var secs = (Date.now() - s.started_at) / 1000, reason = null;
      if (a.p_correct > a.p_total) { reason = 'correct answers out of range'; } else if (a.p_score > a.p_correct * 150) { reason = 'score too high for the answers given'; } else if (secs < a.p_total * 0.6) { reason = 'answered faster than humanly possible'; }
      if (reason) { s.status = 'rejected'; return { data: { ok: false, reason: reason } }; }
      var mult = { easy: 1, medium: 1.5, hard: 2, expert: 2.5, master: 3 }[s.difficulty] || 1, acc = Math.round(a.p_correct * 100 / a.p_total);
      var xp = Math.round(a.p_correct * 5 * mult * (s.mode === 'practice' ? 0.5 : 1)) + (a.p_total >= 5 && s.mode !== 'practice' ? 20 : 0);
      var coins = s.mode === 'practice' ? Math.floor(a.p_correct / 2) : a.p_correct + Math.floor((a.p_max_combo || 0) / 5) + (a.p_total >= 10 && acc >= 80 ? 5 : 0);
      s.status = 'finished';
      d.tables.game_results.push({ id: d.tables.game_results.length + 1, session_id: s.id, user_id: me, mode: s.mode, difficulty: s.difficulty, score: a.p_score, correct: a.p_correct, total: a.p_total, accuracy: acc, coins: coins, xp: xp, created_at: new Date().toISOString() });
      var p = d.tables.profiles.filter(function (x) { return x.id === me; })[0];
      p.xp += xp; p.coins += coins; p.games++; p.answered += a.p_total; p.correct += a.p_correct; p.best_score = Math.max(p.best_score, a.p_score);
      return { data: { ok: true, xp: xp, coins: coins, total_xp: p.xp, total_coins: p.coins, level: lvl(p.xp), accuracy: acc } };
    },
    claim_daily_reward: function (d) {
      var me = d.session && d.session.user.id, p = d.tables.profiles.filter(function (x) { return x.id === me; })[0], t = new Date().toISOString().slice(0, 10);
      if (p.last_daily === t) { return { data: { ok: false, reason: 'Already collected today.', streak: p.daily_streak } }; }
      p.daily_streak = 1; p.last_daily = t; p.coins += 10; p.xp += 10; return { data: { ok: true, coins: 10, xp: 10, streak: 1 } };
    },
    get_leaderboard: function (d, a) {
      if (d.noLeaderboardFn) { return { error: { message: 'Could not find the function public.get_leaderboard in the schema cache' } }; }
      var me = d.session && d.session.user.id, by = {};
      d.tables.game_results.forEach(function (r) { var b = by[r.user_id] = by[r.user_id] || { best: 0, xp: 0, c: 0, t: 0, g: 0 }; b.best = Math.max(b.best, r.score); b.xp += r.xp; b.c += r.correct; b.t += r.total; b.g++; });
      var rows = Object.keys(by).map(function (id) { var p = d.tables.profiles.filter(function (x) { return x.id === id; })[0], b = by[id];
        return { username: p.username, display_name: p.display_name, avatar: {}, games: b.g, is_me: id === me, pub: p.is_public, t: b.t, value: a.p_metric === 'xp' ? b.xp : a.p_metric === 'accuracy' ? Math.round(b.c * 1000 / b.t) / 10 : b.best }; })
        .filter(function (r) { return (r.pub || r.is_me) && (a.p_metric !== 'accuracy' || r.t >= 20); }).sort(function (x, y) { return y.value - x.value; });
      rows.forEach(function (r, i) { r.rank = i + 1; });
      return { data: rows };
    }
  };
  window.supabase = { createClient: function (url, key) {
    if (!/^https:\/\//.test(url) || !key) { throw new Error('bad client config'); }
    return {
      from: function (t) { return new Q(t); },
      // Edge Functions: the test decides what the deployed function answers (d.fn[name] = {status, body|error}); no entry = not deployed
      functions: { invoke: async function (name, o) { var d = load(); (d.fnCalls = d.fnCalls || []).push({ name: name, body: o && o.body }); store(d);
        var f = d.fn && d.fn[name]; if (!f) { return { data: null, error: { message: 'Failed to send a request to the Edge Function', context: { status: 0 } } }; }
        if (f.status && f.status !== 200) { return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { status: f.status, json: async function () { return { error: f.error }; } } } }; }
        return { data: typeof f.body === 'function' ? f.body(o && o.body) : f.body, error: null }; } },
      rpc: async function (name, args) { var d = load();
        if (d.bridge && (d.bridgeAll || /^(battle_|get_battle_|admin_battle|admin_shop_stats|admin_give_item|shop_|equip_look|save_outfit|delete_outfit|toggle_favorite|purchase_history|import_local_items)/.test(name))) {   // real Postgres through the test bridge
          var res = await fetch(d.bridge + '/rpc/' + name, { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': d.session ? d.session.user.id : '' }, body: JSON.stringify(args || {}) });
          var body = await res.json(); return res.ok ? { data: body, error: null } : { data: null, error: body };
        } if (!RPC[name]) { return { data: null, error: { message: 'Could not find the function public.' + name } }; } var r = RPC[name](d, args || {}); store(d); return { data: r.data === undefined ? null : r.data, error: r.error || null }; },
      auth: {
        signUp: async function (c) { var d = load(); if (d.users.some(function (u) { return u.email === c.email; })) { return { data: {}, error: { message: 'User already registered' } }; }
          var id = newUser(d, c.email, c.password, c.options && c.options.data); if (d.requireConfirm) { store(d); return { data: { user: { id: id, email: c.email }, session: null }, error: null }; }
          d.session = { user: { id: id, email: c.email } }; store(d); return { data: { user: d.session.user, session: d.session }, error: null }; },
        signInWithOAuth: async function (o) { var d = load(); if (d.noGoogle) { return { data: {}, error: { message: 'Unsupported provider: provider is not enabled' } }; }
          d.oauthStarted = o.provider; d.oauthRedirect = o.options && o.options.redirectTo; store(d); return { data: { provider: o.provider, url: 'https://accounts.google.com/o/oauth2' }, error: null }; },
        resetPasswordForEmail: async function (email) { var d = load(); d.resetSent = email; store(d); return { data: {}, error: null }; },
        updateUser: async function (c) { var d = load(); if (!d.session) { return { error: { message: 'Auth session missing!' } }; } d.users.forEach(function (u) { if (u.id === d.session.user.id && c.password) { u.password = c.password; } }); store(d); return { data: { user: d.session.user }, error: null }; },
        onAuthStateChange: function (fn) { listeners.push(fn); if (load().recoveryEvent) { setTimeout(function () { var d = load(); fn('PASSWORD_RECOVERY', d.session); }, 50); } return { data: { subscription: { unsubscribe: function () {} } } }; },
        signInWithPassword: async function (c) { var d = load(), u = d.users.filter(function (x) { return x.email === c.email && x.password === c.password; })[0];
          if (!u) { return { data: {}, error: { message: 'Invalid login credentials' } }; }
          if (u.confirmed === false) { return { data: {}, error: { message: 'Email not confirmed' } }; } d.session = { user: { id: u.id, email: u.email } }; store(d); return { data: { user: d.session.user, session: d.session }, error: null }; },
        signOut: async function () { var d = load(); d.session = null; store(d); return { error: null }; },
        getSession: async function () { var d = load(); return { data: { session: d.session }, error: null }; }
      },
      // Storage. With a bridge, uploads and signed links go through the REAL storage.objects policies (as the signed-in user).
      storage: { from: function (bucket) { return {
        upload: async function (path, file) {
          var d = load(); if (d.failStorage) { return { data: null, error: { message: 'Bucket not found' } }; }
          if (d.bridge) {
            var r = await fetch(d.bridge + '/storage', { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': d.session ? d.session.user.id : '' }, body: JSON.stringify({ op: 'upload', bucket: bucket, path: path }) });
            var b = await r.json(); if (!r.ok) { return { data: null, error: b }; }
          }
          d.storage.push(path); store(d); return { data: { path: path }, error: null };
        },
        createSignedUrl: async function (path, secs) {
          var d = load();
          if (d.bridge) {
            var r = await fetch(d.bridge + '/storage', { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': d.session ? d.session.user.id : '' }, body: JSON.stringify({ op: 'sign', bucket: bucket, path: path }) });
            var b = await r.json(); if (!r.ok) { return { data: null, error: b }; }
          }
          (d.signed = d.signed || []).push(path); store(d);
          return { data: { signedUrl: location.origin + '/assets/mascots/classic.webp?signed=' + encodeURIComponent(bucket + '/' + path) + '&expires=' + secs }, error: null };
        },
        getPublicUrl: function (path) { return { data: { publicUrl: 'https://fake.supabase.co/storage/v1/object/public/' + bucket + '/' + path } }; } }; } }
    };
  } };
})();
