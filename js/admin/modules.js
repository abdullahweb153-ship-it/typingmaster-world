/* The 20 admin modules. Content changes go into the DRAFT and reach players after "Publish".
   Player data changes (coins, resets, deletes) apply immediately to the players stored in this browser. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var A = TM.Admin, $ = TM.$, $$ = TM.$$, I = TM.icon, E = TM.emoji, esc = TM.esc;
  function d() { return A.draft(); }
  function save(fn, what) { var x = d(); fn(x); A.saveDraft(x, what); }
  function players() { return TM.Store.allPlayers(); }
  function saved(msg) { TM.toast(I('check') + ' ' + (msg || 'Saved to draft – press Publish to make it live.'), 'good'); }
  function onSave(btn, fn) { $(btn).onclick = function () { try { fn(); } catch (e) { TM.toast(I('triangle-exclamation') + ' ' + esc(e.message), 'bad', 4500); } }; }
  function bar(canvas, labels, values, color) {
    var r = canvas.getBoundingClientRect(), x = canvas.getContext('2d'); canvas.width = r.width * devicePixelRatio; canvas.height = r.height * devicePixelRatio; x.scale(devicePixelRatio, devicePixelRatio);
    var W = r.width, H = r.height, mx = Math.max.apply(null, values.concat([1])), bw = (W - 20) / Math.max(1, values.length); x.font = '11px Inter';
    values.forEach(function (v, i) { var h = (H - 36) * v / mx, bx = 10 + i * bw + 3; x.fillStyle = color || '#3fd2ff'; x.fillRect(bx, H - 20 - h, bw - 6, h); x.fillStyle = '#fff'; x.fillText(v, bx, H - 24 - h); x.fillStyle = 'rgba(232,236,255,.6)'; x.fillText(String(labels[i]).slice(0, 8), bx, H - 6); });
  }
  var MODE_NAMES = { practice: 'Practice', rain: 'Word Rain', race: 'Racing', time: 'Time Attack', sentence: 'Sentence', paragraph: 'Paragraph', endless: 'Endless', finger: 'Finger', daily: 'Daily', multi: 'Multiplayer', learn: 'Learn' };
  var STATS = ['games', 'bestWpm', 'perfect', 'rainWords', 'raceWins', 'dailyStreak', 'fingerDone', 'learnUnits', 'level', 'chars', 'maxMult', 'mpRaces'];
  var ICONS = ['1f389', '1f525', '1f48e', '2328', '26a1', '1f680', '1f451', '1f4af', '1f308', '1f3c1', '1f4c5', '1f590', '1f4da', '2b50', '1f3c5', '1f3c6', '1f947', '1f3af', '1f9e0', '1f381', '1f3b5', '1f514', '1f697', '1f3ce'];
  var typeableText = { typeable: true };

  /* 1 */ A.register({ title: 'Dashboard Analytics', icon: 'chart-line', render: function (el) {
    var ps = players(), games = 0, ms = 0, wsum = 0, byMode = {}, days = {}, today = new Date();
    ps.forEach(function (p) { games += p.data.games; ms += p.data.typingMs; wsum += p.data.wpmSum; p.data.history.forEach(function (h) { byMode[h.mode] = (byMode[h.mode] || 0) + 1; var k = TM.today(new Date(h.at)); days[k] = (days[k] || 0) + 1; }); });
    var dl = [], dv = []; for (var i = 13; i >= 0; i--) { var dt = new Date(today - i * 86400000), k = TM.today(dt); dl.push(k.slice(5)); dv.push(days[k] || 0); }
    var top = ps.slice().sort(function (a, b) { return b.data.bestWpm - a.data.bestWpm; }).slice(0, 5), log = TM.ls.get('tm_admin_log', []).slice(0, 8);
    el.innerHTML = '<div class="hud">' + [['Players', ps.length], ['Games played', games], ['Average WPM', games ? Math.round(wsum / games) : 0], ['Typing time', TM.fmtLong(ms)], ['Game modes on', Object.keys(d().settings.modes).filter(function (k) { return d().settings.modes[k].enabled !== false; }).length + ' / 10'], ['Admins', A.accounts().list.length || 1]].map(function (s) { return '<div class="stat"><small>' + s[0] + '</small><b>' + s[1] + '</b></div>'; }).join('') + '</div>' +
      '<div class="grid g2"><div class="panel"><h2>' + I('chart-column') + ' Games per mode</h2><canvas class="chart" id="an1"></canvas></div><div class="panel"><h2>' + I('calendar-day') + ' Games in the last 14 days</h2><canvas class="chart" id="an2"></canvas></div></div>' +
      '<div class="grid g2" style="margin-top:16px"><div class="panel"><h2>' + I('ranking-star') + ' Top players (this browser)</h2>' + (top.length ? '<table class="t">' + top.map(function (p, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.data.name) + '</td><td>' + p.data.bestWpm + ' WPM</td><td>' + p.data.games + ' games</td></tr>'; }).join('') + '</table>' : '<p class="muted">No players yet.</p>') + '</div>' +
      '<div class="panel"><h2>' + I('list') + ' Recent admin activity</h2>' + log.map(function (l) { return '<div class="small" style="padding:4px 0;border-bottom:1px solid var(--line)">' + new Date(l.at).toLocaleString() + ' · <b>' + esc(l.by) + '</b> · ' + esc(l.action) + '</div>'; }).join('') + '</div></div>' +
      '<p class="small muted" style="margin-top:10px">Analytics are calculated from the players stored in this browser' + (A.online ? '. Online players are listed in Player Management.' : '.') + '</p>';
    var keys = Object.keys(byMode); bar($('#an1'), keys.map(function (k) { return MODE_NAMES[k] || k; }), keys.map(function (k) { return byMode[k]; })); bar($('#an2'), dl, dv, '#8b5cf6');
  } });

  /* 2 */ A.register({ title: 'Player Management', icon: 'users', render: function (el) {
    function draw() {
      var ps = players();
      el.innerHTML = A.panel('Players in this browser', 'users', ps.length ? '<div style="overflow:auto"><table class="t"><tr><th>Name</th><th>Level</th><th>XP</th><th>Coins</th><th>Games</th><th>Best WPM</th><th>Last game</th><th></th></tr>' + ps.map(function (p) {
        var x = p.data; return '<tr><td>' + esc(x.name) + '</td><td>' + TM.Rewards.levelInfo(x.xp).level + '</td><td>' + x.xp + '</td><td>' + x.coins + '</td><td>' + x.games + '</td><td>' + x.bestWpm + '</td><td>' + (x.history[0] ? new Date(x.history[0].at).toLocaleDateString() : '–') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn sm" data-pe="' + p.id + '">' + I('pen') + ' Edit</button> <button class="btn sm" data-pr="' + p.id + '">' + I('rotate-right') + ' Reset</button> <button class="btn sm danger" data-pd="' + p.id + '">' + I('trash') + '</button></td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">No players have played in this browser yet.</p>') + (A.online ? '<div id="pm-on"><p class="muted">Loading online players…</p></div>' : '');
      $$('[data-pe]', el).forEach(function (b) { b.onclick = function () { edit(b.getAttribute('data-pe')); }; });
      $$('[data-pr]', el).forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-pr'), x = TM.Store.load(id); TM.confirm('Reset all progress of ' + esc(x.name) + '?', function () { A.guard(); TM.Store.write(id, TM.blankPlayer(x.name)); TM.Store._cache = null; A.log('Reset player ' + x.name); draw(); }); }; });
      $$('[data-pd]', el).forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-pd'), x = TM.Store.load(id); TM.confirm('Delete player ' + esc(x.name) + ' permanently?', function () { A.guard(); TM.Store.deleteProfile(id); A.log('Deleted player ' + x.name); draw(); }); }; });
      if (A.online) TM.Online.adminPlayers().then(function (rows) { $('#pm-on', el).innerHTML = A.panel('Online players', 'globe', '<table class="t"><tr><th>Name</th><th>XP</th><th>Coins</th><th>Games</th><th>Best WPM</th><th>Joined</th></tr>' + rows.map(function (r) { return '<tr><td>' + esc(r.username) + '</td><td>' + r.xp + '</td><td>' + r.coins + '</td><td>' + r.games + '</td><td>' + r.best_wpm + '</td><td>' + new Date(r.created_at).toLocaleDateString() + '</td></tr>'; }).join('') + '</table>'); }).catch(function (e) { $('#pm-on', el).innerHTML = '<p>' + esc(e.message) + '</p>'; });
    }
    function edit(id) {
      var x = TM.Store.load(id), b = TM.modal('<h2>' + I('pen') + ' Edit ' + esc(x.name) + '</h2><div class="grid g2"><label class="f">Name<input type="text" id="pe-n" maxlength="20" value="' + esc(x.name) + '"></label>' + A.num('pe-c', 'Coins', x.coins, 0, 1000000) + A.num('pe-x', 'XP', x.xp, 0, 100000000) + '</div><p class="small le-err" style="color:var(--bad)" id="pe-e"></p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancel</button><button class="btn primary" id="pe-ok">Save</button></div>');
      b.querySelector('#pe-ok').onclick = function () { try { A.guard(); var n = TM.valid.text($('#pe-n').value, 1, 20); if (!n) throw new Error('Name: 1–20 characters.'); x.name = n; x.coins = A.readNum('pe-c', 'Coins', 0, 1000000); x.xp = A.readNum('pe-x', 'XP', 0, 100000000);
        TM.Store.write(id, x); var pr = TM.Store.profiles(); pr.list.forEach(function (q) { if (q.id === id) q.name = n; }); TM.Store.saveProfiles(pr); TM.Store._cache = null; A.log('Edited player ' + n); TM.closeModal(); draw(); } catch (e) { $('#pe-e').textContent = e.message; } };
    }
    draw();
  } });

  /* 3 */ A.register({ title: 'Admin Accounts', icon: 'user-shield', render: function (el) {
    if (A.online) {
      el.innerHTML = A.panel('Online admins', 'globe', '<p class="muted">In online mode, admins are the accounts in the <code>tm_admins</code> table. Add a new admin by e-mail (the person must have signed up first).</p><form id="oa" class="row"><input type="email" id="oa-e" placeholder="e-mail" style="max-width:320px" required><button class="btn primary">' + I('user-plus') + ' Make admin</button></form>');
      $('#oa').onsubmit = function (e) { e.preventDefault(); TM.Online.adminAddAdmin($('#oa-e').value).then(function () { A.log('Added online admin ' + $('#oa-e').value); TM.toast(I('check') + ' Admin added', 'good'); }).catch(function (er) { TM.toast(esc(er.message), 'bad'); }); }; return;
    }
    function draw() {
      var acc = A.accounts().list, owner = A.user.role === 'owner';
      el.innerHTML = A.panel('Admin accounts (this browser)', 'user-shield', '<table class="t"><tr><th>Username</th><th>Role</th><th>Created</th><th></th></tr>' + acc.map(function (a) { return '<tr><td>' + esc(a.name) + (a.name === A.user.name ? ' <span class="badge">You</span>' : '') + '</td><td>' + a.role + '</td><td>' + new Date(a.created).toLocaleDateString() + '</td><td>' + (owner && a.name !== A.user.name ? '<button class="btn sm danger" data-ad="' + esc(a.name) + '">' + I('trash') + ' Remove</button>' : '') + '</td></tr>'; }).join('') + '</table>' +
        (owner ? '<h3 style="margin-top:16px">Add an admin</h3><form id="na" class="grid g3"><input type="text" id="na-u" placeholder="Username"><input type="password" id="na-p" placeholder="Password (8+, letter + number)" autocomplete="new-password"><select id="na-r"><option value="admin">Admin</option><option value="owner">Owner (can manage admins)</option></select><button class="btn primary">' + I('user-plus') + ' Add</button></form>' : '<p class="small muted">Only owners can add or remove admins.</p>')) +
        A.panel('Change my password', 'lock', '<form id="cp" class="grid g3"><input type="password" id="cp-o" placeholder="Current password" autocomplete="current-password"><input type="password" id="cp-n" placeholder="New password" autocomplete="new-password"><button class="btn primary">' + I('floppy-disk') + ' Change</button></form>');
      if ($('#na')) $('#na').onsubmit = function (e) { e.preventDefault(); A.guard(); A.createAccount($('#na-u').value, $('#na-p').value, $('#na-r').value).then(function (n) { A.log('Added admin ' + n); TM.toast(I('check') + ' Admin added', 'good'); draw(); }).catch(function (er) { TM.toast(esc(er.message), 'bad'); }); };
      $$('[data-ad]', el).forEach(function (b) { b.onclick = function () { var n = b.getAttribute('data-ad'); TM.confirm('Remove admin ' + esc(n) + '?', function () { A.guard(); var a = A.accounts(); a.list = a.list.filter(function (x) { return x.name !== n; }); A.saveAccounts(a); A.log('Removed admin ' + n); draw(); }); }; });
      $('#cp').onsubmit = async function (e) { e.preventDefault(); try { A.guard(); var acc2 = A.accounts().list.filter(function (x) { return x.name === A.user.name; })[0], h = await TM.hashPassword($('#cp-o').value, acc2.salt); if (h.hash !== acc2.hash) throw new Error('Current password is wrong.'); await A.changePassword(A.user.name, $('#cp-n').value); A.log('Changed own password'); TM.toast(I('check') + ' Password changed', 'good'); draw(); } catch (er) { TM.toast(esc(er.message), 'bad'); } };
    }
    draw();
  } });

  /* 4 */ A.register({ title: 'Game Mode Management', icon: 'gamepad', render: function (el) {
    var m = d().settings.modes;
    var extra = { rain: A.num('gm-rain-speed', 'Fall speed ×', m.rain.speed, 0.3, 3, 0.1) + A.num('gm-rain-lives', 'Lives', m.rain.lives, 1, 20) + A.num('gm-rain-spawn', 'Seconds between words', m.rain.spawn, 0.5, 5, 0.1),
      race: A.num('gm-race-pace', 'Pace car speed (WPM)', m.race.paceWpm, 5, 200), time: '<label class="f">Durations (seconds, comma separated)<input type="text" id="gm-time-d" value="' + m.time.durations.join(', ') + '"></label>',
      sentence: A.num('gm-sent-n', 'Sentences per challenge', m.sentence.count, 1, 20), endless: A.num('gm-end-step', 'Correct words per multiplier step', m.endless.multiplierStep, 1, 50),
      daily: A.num('gm-daily-c', 'Daily coins', m.daily.coins, 0, 10000) + A.num('gm-daily-x', 'Daily XP', m.daily.xp, 0, 100000), multi: A.num('gm-multi-max', 'Max players per room (server also limits to 6)', m.multi.maxPlayers, 2, 6) };
    el.innerHTML = '<div class="grid g2">' + TM.MODES.map(function (mo) { var s = m[mo.id] || {}; return '<div class="panel"><label class="switch"><span><b>' + I(mo.icon) + ' ' + mo.title + '</b><br><small class="muted">' + mo.desc + '</small></span><input type="checkbox" data-en="' + mo.id + '"' + (s.enabled !== false ? ' checked' : '') + '></label>' + (extra[mo.id] ? '<div class="grid g2" style="margin-top:10px">' + extra[mo.id] + '</div>' : '') + '</div>'; }).join('') +
      '</div><button class="btn primary" id="gm-save">' + I('floppy-disk') + ' Save modes</button>';
    onSave('#gm-save', function () {
      var dur = $('#gm-time-d').value.split(',').map(function (x) { return TM.valid.num(x.trim(), 10, 600); }); if (dur.some(function (x) { return x == null; }) || !dur.length || dur.length > 5) throw new Error('Durations: 1–5 numbers between 10 and 600.');
      save(function (x) { var mm = x.settings.modes; $$('[data-en]').forEach(function (c) { mm[c.getAttribute('data-en')].enabled = c.checked; });
        mm.rain.speed = A.readNum('gm-rain-speed', 'Fall speed', 0.3, 3); mm.rain.lives = A.readNum('gm-rain-lives', 'Lives', 1, 20); mm.rain.spawn = A.readNum('gm-rain-spawn', 'Spawn time', 0.5, 5);
        mm.race.paceWpm = A.readNum('gm-race-pace', 'Pace car speed', 5, 200); mm.time.durations = dur; mm.sentence.count = A.readNum('gm-sent-n', 'Sentences', 1, 20); mm.endless.multiplierStep = A.readNum('gm-end-step', 'Multiplier step', 1, 50);
        mm.daily.coins = A.readNum('gm-daily-c', 'Daily coins', 0, 10000); mm.daily.xp = A.readNum('gm-daily-x', 'Daily XP', 0, 100000); mm.multi.maxPlayers = A.readNum('gm-multi-max', 'Max players', 2, 6); }, 'game modes'); saved();
    });
  } });

  /* 5 */ A.register({ title: 'Level Management', icon: 'layer-group', render: function (el) {
    var L = d().settings.levels, D = d().settings.difficulty;
    function preview() { var c = { count: Number($('#lv-n').value) || 100, base: Number($('#lv-b').value) || 100, step: Number($('#lv-s').value) || 0 }, rows = '', tot = 0; for (var i = 1; i <= c.count; i++) { var need = c.base + c.step * (i - 1); if (i <= 10 || i % 10 === 0) rows += '<tr><td>' + i + ' → ' + (i + 1) + '</td><td>' + need + ' XP</td><td>' + tot + ' XP</td></tr>'; tot += need; } $('#lv-prev').innerHTML = '<table class="t"><tr><th>Level</th><th>XP needed</th><th>Total XP to reach</th></tr>' + rows + '</table>'; }
    el.innerHTML = '<div class="grid g2">' + A.panel('Level curve', 'layer-group', '<div class="grid g3">' + A.num('lv-n', 'Number of levels', L.count, 10, 300) + A.num('lv-b', 'XP for level 1 → 2', L.base, 10, 100000) + A.num('lv-s', 'Extra XP per level', L.step, 0, 100000) + '</div><div id="lv-prev" style="max-height:340px;overflow:auto;margin-top:10px"></div>') +
      A.panel('Difficulty multipliers (XP & coins, Word Rain speed)', 'gauge-high', '<div class="grid g3">' + A.num('df-b', 'Beginner ×', D.beginner, 0.1, 5, 0.05) + A.num('df-i', 'Intermediate ×', D.intermediate, 0.1, 5, 0.05) + A.num('df-a', 'Advanced ×', D.advanced, 0.1, 5, 0.05) + '</div>') + '</div><button class="btn primary" id="lv-save">' + I('floppy-disk') + ' Save levels</button>';
    ['lv-n', 'lv-b', 'lv-s'].forEach(function (i) { $('#' + i).oninput = preview; }); preview();
    onSave('#lv-save', function () { save(function (x) { x.settings.levels = { count: A.readNum('lv-n', 'Levels', 10, 300), base: A.readNum('lv-b', 'Base XP', 10, 100000), step: A.readNum('lv-s', 'Step', 0, 100000) }; x.settings.difficulty = { beginner: A.readNum('df-b', 'Beginner', 0.1, 5), intermediate: A.readNum('df-i', 'Intermediate', 0.1, 5), advanced: A.readNum('df-a', 'Advanced', 0.1, 5) }; }, 'levels'); saved(); });
  } });

  /* 6, 7, 8 – words, sentences, paragraphs */
  function textList(title, icon, key, groups, fieldLabel, opts) {
    A.register({ title: title, icon: icon, render: function (el) {
      var g = groups[0][0];
      el.innerHTML = '<div class="seg" id="tg">' + groups.map(function (x) { return '<button data-g="' + x[0] + '"' + (x[0] === g ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><div class="panel" id="tl" style="margin-top:14px"></div>';
      function draw() {
        A.listEditor({ el: $('#tl'), title: title + ' – ' + g, minItems: opts.min || 1,
          items: function () { return d()[key][g].map(function (t) { return { text: t }; }); },
          save: function (items, what) { save(function (x) { x[key][g] = items.map(function (r) { return r.text; }); }, what); },
          fields: [{ k: 'text', label: fieldLabel, type: opts.textarea ? 'textarea' : 'text', req: true, typeable: true, minLen: opts.minLen || 1, maxLen: opts.maxLen || 300, pattern: opts.pattern, patternMsg: opts.patternMsg,
            check: function (v, o, idx) { var l = d()[key][g]; return l.some(function (t, i) { return t === v && i !== idx; }) ? 'This already exists.' : null; } }],
          blank: function () { return { text: '' }; },
          bulk: function (lines) { var add = 0, skip = 0; save(function (x) { lines.forEach(function (l) { l = l.replace(/\s+/g, ' ').trim(); if (l && TM.valid.typeable(l) && l.length >= (opts.minLen || 1) && l.length <= (opts.maxLen || 300) && (!opts.pattern || opts.pattern.test(l)) && x[key][g].indexOf(l) < 0) { x[key][g].push(l); add++; } else if (l) skip++; }); }, 'bulk ' + title); return { added: add, skipped: skip }; } });
      }
      $$('#tg button').forEach(function (b) { b.onclick = function () { $$('#tg button').forEach(function (z) { z.classList.remove('on'); }); b.classList.add('on'); g = b.getAttribute('data-g'); draw(); }; }); draw();
    } });
  }
  textList('English Words', 'spell-check', 'words', [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], 'Word', { minLen: 1, maxLen: 30, pattern: /^[A-Za-z'-]+$/, patternMsg: 'one word, letters only', min: 5 });
  textList('Sentence Management', 'paragraph', 'sentences', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'Sentence', { minLen: 10, maxLen: 300, min: 3 });
  textList('Paragraph Management', 'book-open', 'paragraphs', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'Paragraph', { minLen: 80, maxLen: 2000, textarea: true, min: 1 });

  /* 9 */ A.register({ title: 'Finger Lesson Management', icon: 'hand', render: function (el) {
    el.innerHTML = '<div class="panel" id="fl"></div>';
    A.listEditor({ el: $('#fl'), title: 'Finger lessons', minItems: 1, items: function () { return d().fingerLessons; }, save: function (it, w) { save(function (x) { x.fingerLessons = it; }, w); },
      blank: function () { return { id: 'lesson' + Date.now().toString(36).slice(-4), group: 'Rows', title: '', keys: '', text: '' }; },
      fields: [{ k: 'id', label: 'ID', req: true, pattern: /^[a-z0-9_-]{2,30}$/, patternMsg: 'lowercase letters, numbers, - or _', check: function (v, o, idx) { return d().fingerLessons.some(function (l, i) { return l.id === v && i !== idx; }) ? 'ID already used.' : null; } },
        { k: 'group', label: 'Group', type: 'select', opts: [['Rows', 'Rows'], ['Hands', 'Hands'], ['Fingers', 'Fingers']] }, { k: 'title', label: 'Title', req: true, maxLen: 40 },
        { k: 'keys', label: 'Keys practised', req: true, maxLen: 40, typeable: true }, { k: 'text', label: 'Lesson text', type: 'textarea', req: true, typeable: true, minLen: 5, maxLen: 600 }] });
  } });

  /* 10 */ A.register({ title: 'Rewards & XP', icon: 'star', render: function (el) {
    var r = d().settings.rewards;
    el.innerHTML = '<div class="grid g2">' + A.panel('XP & coins per game', 'star', '<div class="grid g2">' + A.num('rw-x', 'XP per typed character', r.xpPerChar, 0, 20, 0.05) + A.num('rw-c', 'Coins per correct word', r.coinPerWord, 0, 20, 0.05) +
      A.num('rw-a', 'Bonus for 95%+ accuracy', r.accuracyBonus, 0, 10000) + A.num('rw-b', 'Bonus for a new personal best', r.bestBonus, 0, 10000) + '</div><p class="small muted">Final XP = characters × XP per character × difficulty × accuracy. Results faster than 250 WPM get no rewards.</p>') +
      A.panel('Daily login rewards (coins per day of the streak)', 'gift', '<label class="f">Comma separated, 1–14 values<input type="text" id="rw-l" value="' + r.dailyLogin.join(', ') + '"></label>') + '</div><button class="btn primary" id="rw-save">' + I('floppy-disk') + ' Save rewards</button><div class="panel" id="rw-m" style="margin-top:16px"></div>';
    onSave('#rw-save', function () { var l = $('#rw-l').value.split(',').map(function (x) { return TM.valid.num(x.trim(), 0, 100000); }); if (!l.length || l.length > 14 || l.some(function (x) { return x == null; })) throw new Error('Daily login: 1–14 numbers.');
      save(function (x) { var rr = x.settings.rewards; rr.xpPerChar = A.readNum('rw-x', 'XP per character', 0, 20); rr.coinPerWord = A.readNum('rw-c', 'Coins per word', 0, 20); rr.accuracyBonus = A.readNum('rw-a', 'Accuracy bonus', 0, 10000); rr.bestBonus = A.readNum('rw-b', 'Best bonus', 0, 10000); rr.dailyLogin = l; }, 'rewards'); saved(); });
    A.listEditor({ el: $('#rw-m'), title: 'Daily missions', items: function () { return d().settings.missions; }, save: function (it, w) { save(function (x) { x.settings.missions = it; }, w); },
      blank: function () { return { id: 'm' + Date.now().toString(36).slice(-4), title: '', goal: 1, stat: 'games', coins: 20 }; },
      fields: [{ k: 'id', label: 'ID', req: true, pattern: /^[a-z0-9_-]{2,30}$/, patternMsg: 'lowercase id' }, { k: 'title', label: 'Title', req: true, maxLen: 60 },
        { k: 'stat', label: 'Counts', type: 'select', opts: [['games', 'Games finished'], ['chars', 'Characters typed'], ['acc95', 'Games with 95%+ accuracy'], ['wpm30', 'Games with 30+ WPM']] },
        { k: 'goal', label: 'Goal', type: 'number', min: 1, max: 100000 }, { k: 'coins', label: 'Reward coins', type: 'number', min: 0, max: 100000 }] });
  } });

  /* 11 */ A.register({ title: 'Coins Management', icon: 'coins', render: function (el) {
    var ps = players();
    el.innerHTML = A.panel('Give or remove coins', 'coins', ps.length ? '<form id="cm" class="grid g3"><select id="cm-p">' + ps.map(function (p) { return '<option value="' + p.id + '">' + esc(p.data.name) + ' (' + p.data.coins + ' coins)</option>'; }).join('') + '</select>' + '<input type="number" id="cm-n" placeholder="Amount, e.g. 100 or -50">' + '<button class="btn primary">' + I('coins') + ' Apply</button></form>' : '<p class="muted">No players yet.</p>') +
      '<div class="panel" id="cm-t"></div><div class="panel" id="cm-k" style="margin-top:16px"></div><div class="panel" id="cm-c" style="margin-top:16px"></div>';
    if ($('#cm')) $('#cm').onsubmit = function (e) { e.preventDefault(); A.guard(); var n = TM.valid.num($('#cm-n').value, -1000000, 1000000), id = $('#cm-p').value; if (n == null || n === 0) return TM.toast('Enter a non-zero amount.', 'bad');
      var x = TM.Store.load(id); x.coins = Math.max(0, x.coins + Math.round(n)); TM.Store.write(id, x); TM.Store._cache = null; A.log((n > 0 ? 'Gave ' : 'Removed ') + Math.abs(n) + ' coins ' + (n > 0 ? 'to ' : 'from ') + x.name); TM.toast(I('check') + ' ' + esc(x.name) + ' now has ' + x.coins + ' coins', 'good'); A.open(A.cur); };
    [['themes', 'Theme prices', 'cm-t'], ['keyboards', 'Keyboard design prices', 'cm-k'], ['cars', 'Car skin prices', 'cm-c']].forEach(function (c) {
      A.listEditor({ el: $('#' + c[2]), title: c[1], minItems: 1, items: function () { return d()[c[0]]; }, save: function (it, w) { save(function (x) { x[c[0]] = it; }, w); },
        fields: [{ k: 'name', label: 'Name', req: true, maxLen: 30 }, { k: 'price', label: 'Price (coins)', type: 'number', min: 0, max: 1000000 }, { k: 'level', label: 'Required level', type: 'number', min: 1, max: 300 }] });
    });
    $$('#cm-t .le-add, #cm-k .le-add, #cm-c .le-add').forEach(function (b) { b.style.display = 'none'; });
  } });

  /* 12 */ A.register({ title: 'Achievement Management', icon: 'award', render: function (el) {
    el.innerHTML = '<div class="panel" id="ac"></div>';
    A.listEditor({ el: $('#ac'), title: 'Achievements', items: function () { return d().achievements.map(function (a) { var m = /^(\w+)>=(\d+)$/.exec(a.rule.replace(/\s/g, '')) || []; return TM.merge(a, { stat: m[1] || 'games', value: Number(m[2] || 1) }); }); },
      save: function (it, w) { save(function (x) { x.achievements = it.map(function (a) { return { id: a.id, title: a.title, desc: a.desc, icon: a.icon, rule: a.stat + '>=' + a.value, coins: a.coins }; }); }, w); },
      blank: function () { return { id: 'a' + Date.now().toString(36).slice(-4), title: '', desc: '', icon: '1f3c6', stat: 'games', value: 1, coins: 20 }; },
      fields: [{ k: 'id', label: 'ID', req: true, pattern: /^[a-z0-9_-]{2,30}$/, patternMsg: 'lowercase id', check: function (v, o, idx) { return d().achievements.some(function (a, i) { return a.id === v && i !== idx; }) ? 'ID already used.' : null; } },
        { k: 'icon', label: 'Icon', type: 'select', opts: ICONS.map(function (c) { return [c, c]; }), render: function (v) { return E(v); } }, { k: 'title', label: 'Title', req: true, maxLen: 40 }, { k: 'desc', label: 'Description', req: true, maxLen: 120 },
        { k: 'stat', label: 'Unlock when', type: 'select', opts: STATS.map(function (s) { return [s, s]; }) }, { k: 'value', label: 'is at least', type: 'number', min: 1, max: 100000000 }, { k: 'coins', label: 'Reward coins', type: 'number', min: 0, max: 100000 }] });
  } });

  /* 13 */ A.register({ title: 'Daily Challenge', icon: 'calendar-day', render: function (el) {
    el.innerHTML = A.panel('Today', 'calendar-day', '<p><b>' + TM.today() + ':</b> <span style="font-family:var(--mono)">' + esc(TM.Daily.today().text) + '</span></p><p class="small muted">Without a scheduled text, the game picks two sentences automatically from the date (the same for everyone).</p>') + '<div class="panel" id="dc"></div>';
    A.listEditor({ el: $('#dc'), title: 'Scheduled daily texts', items: function () { return d().daily; }, save: function (it, w) { save(function (x) { x.daily = it.sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }, w); },
      blank: function () { return { date: TM.today(), text: '', coins: 50, xp: 120 }; },
      fields: [{ k: 'date', label: 'Date', type: 'date', check: function (v, o, idx) { return d().daily.some(function (x, i) { return x.date === v && i !== idx; }) ? 'That date already has a text.' : null; } },
        { k: 'text', label: 'Text', type: 'textarea', req: true, typeable: true, minLen: 20, maxLen: 600 }, { k: 'coins', label: 'Coins', type: 'number', min: 0, max: 100000 }, { k: 'xp', label: 'XP', type: 'number', min: 0, max: 100000 }] });
  } });

  /* 14 */ A.register({ title: 'Leaderboard Management', icon: 'ranking-star', render: function (el) {
    var mode = 'all';
    function draw() {
      var rows = players().map(function (p) { return { id: p.id, name: p.data.name, wpm: mode === 'all' ? p.data.bestWpm : (p.data.bests[mode] || 0) }; }).filter(function (r) { return r.wpm; }).sort(function (a, b) { return b.wpm - a.wpm; });
      el.innerHTML = A.panel('Local leaderboard', 'ranking-star', '<div class="row" style="margin-bottom:10px"><select id="lb-m" style="width:auto"><option value="all">All modes</option>' + TM.MODES.map(function (m) { return '<option value="' + m.id + '"' + (m.id === mode ? ' selected' : '') + '>' + m.title + '</option>'; }).join('') + '</select><button class="btn sm danger" id="lb-all">' + I('broom') + ' Reset all leaderboards</button></div>' +
        (rows.length ? '<table class="t"><tr><th>#</th><th>Player</th><th>Best WPM</th><th></th></tr>' + rows.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + r.wpm + '</td><td><button class="btn sm danger" data-rm="' + r.id + '">' + I('trash') + ' Remove score</button></td></tr>'; }).join('') + '</table>' : '<p class="muted">No scores.</p>') +
        '<p class="small muted">Removing a score clears that player\'s best for this mode (e.g. a suspicious result). The online leaderboard is calculated on the server from checked results.</p>');
      $('#lb-m').onchange = function () { mode = this.value; draw(); };
      $$('[data-rm]', el).forEach(function (b) { b.onclick = function () { A.guard(); var id = b.getAttribute('data-rm'), x = TM.Store.load(id); if (mode === 'all') { x.bestWpm = 0; x.bests = {}; } else { delete x.bests[mode]; x.bestWpm = Math.max.apply(null, [0].concat(Object.keys(x.bests).map(function (k) { return x.bests[k]; }))); } TM.Store.write(id, x); TM.Store._cache = null; A.log('Removed leaderboard score of ' + x.name + ' (' + mode + ')'); draw(); }; });
      $('#lb-all').onclick = function () { TM.confirm('Reset the best scores of every player in this browser?', function () { A.guard(); players().forEach(function (p) { p.data.bests = {}; p.data.bestWpm = 0; TM.Store.write(p.id, p.data); }); TM.Store._cache = null; A.log('Reset all leaderboards'); draw(); }); };
    }
    draw();
  } });

  /* 15 */ A.register({ title: 'Game Settings', icon: 'sliders', render: function (el) {
    var p = d().settings.playerDefaults || {};
    function sw(id, label, v) { return '<label class="switch"><span>' + label + '</span><input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '></label>'; }
    el.innerHTML = A.panel('Defaults for new players / devices', 'sliders', sw('gs-kb', 'Show on-screen keyboard', p.showKeyboard) + sw('gs-h', 'Show animated hands', p.showHands) + sw('gs-st', 'Strict mode (wrong keys not accepted)', p.strict) +
      '<div class="grid g2" style="margin-top:10px">' + A.num('gs-fs', 'Text size (px)', p.fontSize || 30, 18, 44) + '<label class="f">Caret<select id="gs-c"><option value="line"' + (p.caret !== 'block' ? ' selected' : '') + '>Line</option><option value="block"' + (p.caret === 'block' ? ' selected' : '') + '>Block</option></select></label></div><p class="small muted">Players can still change their own settings. Game speeds, timers and multipliers are in Game Mode and Level Management.</p>') +
      '<button class="btn primary" id="gs-save">' + I('floppy-disk') + ' Save settings</button>';
    onSave('#gs-save', function () { save(function (x) { x.settings.playerDefaults = { showKeyboard: $('#gs-kb').checked, showHands: $('#gs-h').checked, strict: $('#gs-st').checked, fontSize: A.readNum('gs-fs', 'Text size', 18, 44), caret: $('#gs-c').value }; }, 'game settings'); saved(); });
  } });

  /* 16 */ A.register({ title: 'Theme & Colors', icon: 'palette', render: function (el) {
    var x0 = d(), sel = x0.settings.defaultTheme;
    function draw() {
      var x = d(), th = x.themes.filter(function (t) { return t.id === sel; })[0] || x.themes[0];
      el.innerHTML = '<div class="grid g2">' + A.panel('Theme colours', 'palette', '<label class="f">Theme<select id="th-s">' + x.themes.map(function (t) { return '<option value="' + t.id + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label>' +
        '<div class="grid g3" style="margin-top:10px">' + [['bg', 'Background'], ['panel', 'Panels'], ['accent', 'Accent (neon)'], ['accent2', 'Accent 2'], ['text', 'Text']].map(function (c) { return '<label class="f">' + c[1] + '<input type="color" data-c="' + c[0] + '" value="' + th.colors[c[0]] + '"></label>'; }).join('') + '</div>' +
        '<label class="switch"><span>Default theme for new players</span><input type="checkbox" id="th-def"' + (x.settings.defaultTheme === sel ? ' checked' : '') + '></label><div class="row"><button class="btn primary" id="th-save">' + I('floppy-disk') + ' Save colours</button><button class="btn" id="th-reset">' + I('rotate-right') + ' Restore original colours</button></div>') +
        '<div class="panel" id="th-prev"><h2>' + I('eye') + ' Preview</h2><div class="banner">' + E('1f514') + ' Announcement banner</div><div class="row"><button class="btn primary">Primary button</button><button class="btn">Button</button></div><div class="stat" style="margin-top:12px"><small>WPM</small><b>72</b></div><p>Normal text and <span style="color:var(--accent)">accent text</span>.</p></div></div>';
      function live() { var pr = $('#th-prev'); $$('[data-c]').forEach(function (i) { pr.style.setProperty('--' + i.getAttribute('data-c'), i.value); }); pr.style.background = 'var(--panel)'; pr.style.color = 'var(--text)'; }
      $$('[data-c]').forEach(function (i) { i.oninput = live; }); live();
      $('#th-s').onchange = function () { sel = this.value; draw(); };
      onSave('#th-save', function () { save(function (y) { var t = y.themes.filter(function (q) { return q.id === sel; })[0]; $$('[data-c]').forEach(function (i) { var v = TM.valid.color(i.value); if (!v) throw new Error('Invalid colour'); t.colors[i.getAttribute('data-c')] = v; }); if ($('#th-def').checked) y.settings.defaultTheme = sel; y.settings.customColors = null; }, 'theme ' + sel); saved(); });
      $('#th-reset').onclick = function () { var orig = TM.DEFAULT_CONTENT.themes.filter(function (q) { return q.id === sel; })[0]; if (!orig) return; save(function (y) { y.themes.filter(function (q) { return q.id === sel; })[0].colors = TM.clone(orig.colors); }, 'reset theme ' + sel); draw(); };
    }
    draw();
  } });

  /* 17 */ A.register({ title: 'Sound & Music', icon: 'music', render: function (el) {
    var a = d().settings.audio;
    el.innerHTML = A.panel('Default sound for new players', 'volume-high', '<div class="grid g2">' + A.num('sm-s', 'Sound effects volume (0–1)', a.sfx, 0, 1, 0.05) + A.num('sm-m', 'Music volume (0–1)', a.music, 0, 1, 0.05) + '</div>' +
      '<label class="switch"><span>Background music on by default</span><input type="checkbox" id="sm-on"' + (a.musicOn ? ' checked' : '') + '></label><label class="f">Key sound<select id="sm-k">' + [['click', 'Click'], ['typewriter', 'Typewriter'], ['soft', 'Soft'], ['off', 'Off']].map(function (o) { return '<option value="' + o[0] + '"' + (a.keySound === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<div class="row" style="margin-top:12px">' + [['key', 'Key'], ['good', 'Correct'], ['bad', 'Wrong'], ['word', 'Word'], ['level', 'Level up'], ['achievement', 'Achievement']].map(function (s) { return '<button class="btn sm" data-t="' + s[0] + '">' + I('play') + ' ' + s[1] + '</button>'; }).join('') + '<button class="btn sm" id="sm-mu">' + I('music') + ' Music test</button></div>') +
      '<button class="btn primary" id="sm-save">' + I('floppy-disk') + ' Save sound</button>';
    $$('[data-t]').forEach(function (b) { b.onclick = function () { TM.Audio.unlock(); TM.Audio[b.getAttribute('data-t')](); }; });
    var on = false; $('#sm-mu').onclick = function () { TM.Audio.unlock(); on = !on; if (on) TM.Audio.musicStart(); else TM.Audio.musicStop(); };
    onSave('#sm-save', function () { save(function (x) { x.settings.audio = { sfx: A.readNum('sm-s', 'Sound volume', 0, 1), music: A.readNum('sm-m', 'Music volume', 0, 1), musicOn: $('#sm-on').checked, keySound: $('#sm-k').value }; }, 'sound'); saved(); });
  } });

  /* 18 */ A.register({ title: 'Announcements', icon: 'bullhorn', render: function (el) {
    el.innerHTML = '<div class="panel" id="an"></div><p class="small muted">Active announcements are shown as a banner on the game home screen after publishing.</p>';
    A.listEditor({ el: $('#an'), title: 'Announcements', items: function () { return d().announcements; }, save: function (it, w) { save(function (x) { x.announcements = it; }, w); },
      blank: function () { return { id: TM.uid(), text: '', type: 'info', active: true }; },
      fields: [{ k: 'text', label: 'Message', req: true, maxLen: 200 }, { k: 'type', label: 'Type', type: 'select', opts: [['info', 'Info'], ['event', 'Event']] }, { k: 'active', label: 'Active', type: 'bool' }] });
  } });

  /* 19 */ A.register({ title: 'Reports & Statistics', icon: 'table-list', render: function (el) {
    var agg = {}, fing = {}, rows = [];
    players().forEach(function (p) { p.data.history.forEach(function (h) { var a = agg[h.mode] || (agg[h.mode] = { n: 0, wpm: 0, acc: 0, chars: 0, ms: 0 }); a.n++; a.wpm += h.wpm; a.acc += h.acc; a.chars += h.chars; a.ms += h.ms; rows.push([p.data.name, h.mode, h.wpm, h.acc, h.chars, Math.round(h.ms / 1000), new Date(h.at).toISOString()]); });
      Object.keys(p.data.fingerStats).forEach(function (f) { var s = fing[f] || (fing[f] = { ok: 0, err: 0 }); s.ok += p.data.fingerStats[f].ok; s.err += p.data.fingerStats[f].err; }); });
    el.innerHTML = A.panel('Per mode', 'table-list', '<table class="t"><tr><th>Mode</th><th>Games</th><th>Avg WPM</th><th>Avg accuracy</th><th>Characters</th><th>Time</th></tr>' + Object.keys(agg).map(function (k) { var a = agg[k]; return '<tr><td>' + (MODE_NAMES[k] || k) + '</td><td>' + a.n + '</td><td>' + Math.round(a.wpm / a.n) + '</td><td>' + TM.round(a.acc / a.n, 1) + '%</td><td>' + a.chars + '</td><td>' + TM.fmtLong(a.ms) + '</td></tr>'; }).join('') + '</table>' + (rows.length ? '' : '<p class="muted">No games recorded yet.</p>')) +
      A.panel('Finger accuracy (all players)', 'hand', '<div class="fbars">' + Object.keys(TM.FINGERS).map(function (f) { var s = fing[f] || { ok: 0, err: 0 }, t = s.ok + s.err; return '<div class="fb"><span>' + TM.FINGERS[f] + '</span><div class="bar"><i style="width:' + (t ? s.ok / t * 100 : 0) + '%"></i></div><b>' + (t ? Math.round(s.ok / t * 100) + '%' : '–') + '</b></div>'; }).join('') + '</div>') +
      '<button class="btn primary" id="rp-csv">' + I('file-export') + ' Export all games (CSV)</button>';
    $('#rp-csv').onclick = function () { var csv = 'player,mode,wpm,accuracy,characters,seconds,date\n' + rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n'); TM.download('typing-master-report-' + TM.today() + '.csv', csv, 'text/csv'); A.log('Exported CSV report'); };
  } });

  /* 20 */ A.register({ title: 'Backup & Restore', icon: 'database', render: function (el) {
    el.innerHTML = '<div class="grid g2">' + A.panel('Backup', 'download', '<p class="small muted">Downloads everything stored in this browser: published content, draft, players and settings. Admin password hashes are included only if you tick the box.</p><label class="switch"><span>Include admin accounts (hashed)</span><input type="checkbox" id="bk-adm"></label><button class="btn primary" id="bk-exp">' + I('file-export') + ' Download backup</button>') +
      A.panel('Restore', 'upload', '<p class="small muted">Restoring replaces the content and players in this browser. Make a backup first.</p><label class="btn">' + I('file-import') + ' Choose backup file<input type="file" id="bk-imp" accept=".json" hidden></label>') +
      A.panel('Reset content', 'broom', '<p class="small muted">Puts all words, sentences, lessons, rewards and settings back to the original defaults (into the draft). Players are not touched.</p><button class="btn danger" id="bk-reset">' + I('broom') + ' Reset content to defaults</button>') + '</div>';
    $('#bk-exp').onclick = function () { A.guard(); var out = { app: 'Typing Master', kind: 'admin-backup', version: 1, exported: new Date().toISOString(), published: TM.ls.get('tm_content_published', null), draft: TM.ls.get('tm_content_draft', null), players: TM.Store.exportAll() };
      if ($('#bk-adm').checked) out.admins = A.accounts(); TM.Feat.askPass('Enter 10+ characters to encrypt the file. Leave empty for an unencrypted file (not allowed with admin accounts). A forgotten passphrase cannot be recovered.', function (pass) {
        if (!pass && out.admins) return TM.toast('A passphrase is required when admin accounts are included.', 'bad');
        (pass ? TM.Feat.encryptBackup(out, pass) : Promise.resolve(out)).then(function (o) { TM.download('typing-master-admin-backup-' + TM.today() + '.json', JSON.stringify(o, null, 1)); A.log('Downloaded backup'); }).catch(function (e) { TM.toast(esc(e.message), 'bad'); });
      }); };
    $('#bk-imp').onchange = function () { var f = this.files[0]; if (!f) return; TM.readFile(f).then(function (t) { var env = JSON.parse(t); if (!env || env.kind !== 'encrypted-backup') return env;
      return new Promise(function (res, rej) { TM.Feat.askPass('This backup is encrypted. Enter its passphrase.', function (p) { TM.Feat.decryptBackup(env, p).then(res, rej); }); }); }).then(function (raw) { var o = TM.cleanImport(raw); if (!o || o.app !== 'Typing Master' || o.kind !== 'admin-backup') throw new Error('Not a Typing Master admin backup.');
      TM.confirm('Restore this backup? Current content and players in this browser will be replaced.', function () { A.guard(); if (o.published && o.published.data && typeof o.published.data === 'object') TM.ls.set('tm_content_published', o.published); else TM.ls.del('tm_content_published'); if (o.draft) TM.ls.set('tm_content_draft', o.draft); else TM.ls.del('tm_content_draft');
        if (o.players) TM.Store.importAll(o.players); if (o.admins && o.admins.list && o.admins.list.length) A.saveAccounts(o.admins); TM.resetContentCache(); A.log('Restored backup'); TM.toast(I('check') + ' Backup restored', 'good'); A.markDirty(); }); }).catch(function (e) { TM.toast(esc(e.message), 'bad'); }); };
    $('#bk-reset').onclick = function () { TM.confirm('Reset all content to the original defaults (in the draft)?', function () { A.saveDraft(TM.clone(TM.DEFAULT_CONTENT), 'reset content to defaults'); TM.toast(I('check') + ' Draft reset – press Publish to apply.', 'good'); }); };
  } });

  /* 21 – Scheduler & Tournaments (feature 19). Online: the server publishes due content (tm_apply_due_publishes).
     Local (no server): the schedule is kept in this browser and runs the next time this admin panel opens. */
  var SCHED_KEY = 'tm_schedule_local';
  A.applyDueLocal = function () {
    var list = TM.ls.get(SCHED_KEY, []), now = Date.now();
    var due = list.filter(function (x) { return Date.parse(x.at) <= now; });
    if (!due.length) return false;
    due.sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at); });
    var newest = due[due.length - 1];
    TM.ls.set('tm_content_published', { data: newest.data, at: new Date().toISOString(), by: 'scheduled' });
    TM.resetContentCache();
    TM.ls.set(SCHED_KEY, list.filter(function (x) { return due.indexOf(x) < 0; }));
    return true;
  };
  function localIso(v) { return v ? new Date(v).toISOString() : null; }
  A.register({ title: 'Scheduler & Tournaments', icon: 'calendar-day', render: function (el) {
    var online = A.mode() === 'online' && A.online;
    el.innerHTML = '<div class="panel"><h2>' + I('calendar-day') + ' Scheduled publishing</h2>' +
      '<p class="small muted">Schedule the current <b>draft</b> to go live at a set time. ' + (online ? 'The server publishes it at that time, even when no admin page is open.' : 'Local mode: it goes live the next time the Scheduler screen is opened in this browser after that time.') + '</p>' +
      '<div class="row"><input type="datetime-local" id="sc-at"><button class="btn primary" id="sc-add">' + I('calendar-day') + ' Schedule draft</button></div><div id="sc-list" style="margin-top:12px"></div></div>' +
      (online ? '<div class="panel" style="margin-top:16px"><h2>' + I('trophy') + ' Tournaments</h2><div class="grid g2" style="gap:8px">' +
        '<label class="f">Title<input id="tn-t" maxlength="60"></label><label class="f">Starts<input id="tn-s" type="datetime-local"></label><label class="f">Ends<input id="tn-e" type="datetime-local"></label></div>' +
        '<label class="f" style="margin-top:8px">Text (20–2000 normal keyboard characters)<textarea id="tn-x" rows="3" maxlength="2000"></textarea></label>' +
        '<button class="btn primary" id="tn-add" style="margin-top:8px">' + I('plus') + ' Create tournament</button>' +
        '<p class="small muted">Players can see the text only after the start time. Results are checked by the server.</p><div id="tn-list" style="margin-top:12px"></div></div>'
        : '<p class="small muted" style="margin-top:12px">Tournaments need the online server (see supabase/v2_features.sql and the README).</p>');
    function refresh() {
      var box = el.querySelector('#sc-list');
      if (online) {
        TM.Online.scheduleList().then(function (rows) {
          box.innerHTML = rows.length ? rows.map(function (r) { return '<div class="row" style="justify-content:space-between;margin:6px 0"><span>' + new Date(r.publish_at).toLocaleString() + (r.applied_at ? ' · published' : ' · waiting') + '</span>' +
            (r.applied_at ? '' : '<button class="btn sm danger" data-cancel="' + r.id + '">' + I('trash') + ' Cancel</button>') + '</div>'; }).join('') : '<p class="muted">Nothing scheduled.</p>';
          box.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { TM.Online.scheduleCancel(b.getAttribute('data-cancel')).then(refresh).catch(function (e) { TM.toast(esc(e.message), 'bad'); }); }; });
        }).catch(function (e) { box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; });
      } else {
        A.applyDueLocal();
        var list = TM.ls.get(SCHED_KEY, []);
        box.innerHTML = list.length ? list.map(function (r, i) { return '<div class="row" style="justify-content:space-between;margin:6px 0"><span>' + new Date(r.at).toLocaleString() + ' · waiting</span><button class="btn sm danger" data-cancel="' + i + '">' + I('trash') + ' Cancel</button></div>'; }).join('') : '<p class="muted">Nothing scheduled.</p>';
        box.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { var l = TM.ls.get(SCHED_KEY, []); l.splice(Number(b.getAttribute('data-cancel')), 1); TM.ls.set(SCHED_KEY, l); refresh(); }; });
      }
    }
    el.querySelector('#sc-add').onclick = function () {
      try {
        A.guard();
        var at = el.querySelector('#sc-at').value; if (!at || Date.parse(at) <= Date.now()) throw new Error('Pick a time in the future.');
        var data = A.draft();
        if (online) TM.Online.schedulePublish(localIso(at), data).then(function () { TM.toast(I('check') + ' Scheduled.', 'good'); refresh(); }).catch(function (e) { TM.toast(esc(e.message), 'bad', 4500); });
        else { var l = TM.ls.get(SCHED_KEY, []); l.push({ id: TM.uid(), at: localIso(at), data: data }); TM.ls.set(SCHED_KEY, l); TM.toast(I('check') + ' Scheduled in this browser.', 'good'); refresh(); }
      } catch (e) { TM.toast(I('triangle-exclamation') + ' ' + esc(e.message), 'bad', 4500); }
    };
    if (online) {
      function tnList() {
        TM.Online.tournamentList().then(function (rows) {
          el.querySelector('#tn-list').innerHTML = rows.length ? rows.map(function (t) { return '<div class="small" style="margin:4px 0">' + esc(t.title) + ' · ' + t.state + ' · ' + t.entries + ' players</div>'; }).join('') : '<p class="muted small">No tournaments yet.</p>';
        }).catch(function (e) { TM.toast(esc(e.message), 'bad'); });
      }
      el.querySelector('#tn-add').onclick = function () {
        try {
          A.guard();
          var t = TM.valid.text(el.querySelector('#tn-t').value, 1, 60), x = el.querySelector('#tn-x').value.replace(/\s+/g, ' ').trim();
          var s = el.querySelector('#tn-s').value, e2 = el.querySelector('#tn-e').value;
          if (!t) throw new Error('Give the tournament a title.');
          if (x.length < 20 || !TM.valid.typeable(x)) throw new Error('Text: 20+ normal keyboard characters.');
          if (!s || !e2 || Date.parse(e2) <= Date.parse(s)) throw new Error('The end must be after the start.');
          TM.Online.adminCreateTournament(t, x, localIso(s), localIso(e2)).then(function () { TM.toast(I('check') + ' Tournament created.', 'good'); tnList(); }).catch(function (er) { TM.toast(esc(er.message), 'bad', 4500); });
        } catch (er) { TM.toast(I('triangle-exclamation') + ' ' + esc(er.message), 'bad', 4500); }
      };
      tnList();
    }
    refresh();
  } });
  /* 22 */ A.register({ title: 'Online analytics', icon: 'chart-line', render: function (el) {
    if (!(A.mode() === 'online' && A.online)) { el.innerHTML = '<div class="panel"><p class="muted">Online analytics need the online server (Supabase). Local mode has no platform-wide numbers.</p></div>'; return; }
    el.innerHTML = '<div class="panel"><h2>' + I('chart-line') + ' Platform totals</h2><p class="small muted">Counts from the server, read when this page opens. Only admins can read them.</p><div id="oa-box">Loading…</div></div>';
    TM.Online.adminStats().then(function (s) {
      var labels = [['players', 'Players'], ['active_7d', 'Active in the last 7 days'], ['runs_valid', 'Valid runs'], ['runs_flagged', 'Runs flagged for review'], ['classes', 'Classes'], ['class_members', 'Class members'], ['tournaments', 'Tournaments']];
      el.querySelector('#oa-box').innerHTML = '<table class="t">' + labels.map(function (l) {
        return '<tr><td>' + l[1] + '</td><td><b>' + esc(String(s[l[0]] == null ? 0 : s[l[0]])) + '</b></td></tr>';
      }).join('') + '</table><p class="small muted">Flagged runs are left out of weekly seasons and certificates.</p>';
    }).catch(function (e) { el.querySelector('#oa-box').innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; });
  } });
  /* 23, 24 */ [
    { title: 'Certificates', icon: 'circle-check', load: 'adminCertificates', head: ['Code', 'Name', 'WPM', 'Status', ''] },
    { title: 'Activity log', icon: 'chart-line', load: 'adminLogs', head: ['When', 'Action', 'Target', 'Reason', 'Admin'] }
  ].forEach(function (m) {
    A.register({ title: m.title, icon: m.icon, render: function (el) {
      if (!(A.mode() === 'online' && A.online)) { el.innerHTML = '<div class="panel"><p class="muted">This needs the online server (Supabase).</p></div>'; return; }
      el.innerHTML = '<div class="panel"><h2>' + I(m.icon) + ' ' + m.title + '</h2><input type="search" placeholder="Search" aria-label="Search"> <button class="btn">Search</button><div style="overflow-x:auto"></div></div>';
      var q = el.querySelector('input'), box = el.querySelector('div div');
      function fail(e) { TM.toast(esc(e.message), 'bad', 4500); }
      function cells(r) {
        if (m.load === 'adminLogs') return [new Date(r.at).toLocaleString(), r.action, r.target, r.detail, String(r.actor || 'server').slice(0, 8)].map(esc);
        return [esc(r.code), esc(r.name), esc(String(r.wpm)), r.revoked ? 'Revoked' : 'Valid', '<button class="btn" data-code="' + esc(r.code) + '" data-to="' + !r.revoked + '">' + (r.revoked ? 'Restore' : 'Revoke') + '</button>' + (r.revoked ? '' :
          /* kept after the Revoke button: its handler looks for the reason box just before itself */
          ' <button class="btn" data-dl="' + esc(r.code) + '" data-format="png">PNG</button> <button class="btn" data-dl="' + esc(r.code) + '" data-format="pdf">PDF</button>')];
      }
      function load() {
        TM.Online[m.load](q.value).then(function (rows) {
          box.innerHTML = rows.length ? '<table class="t"><tr><th>' + m.head.join('</th><th>') + '</th></tr>' + rows.map(function (r) { return '<tr><td>' + cells(r).join('</td><td>') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">Nothing found.</p>';
          box.querySelectorAll('[data-dl]').forEach(function (b) {
            b.onclick = function () {
              var r = rows.filter(function (x) { return x.code === b.dataset.dl; })[0];
              b.disabled = true;
              TM.Certificate.download({ id: r.code, name: r.name, date: r.issued_on, wpm: r.wpm, acc: r.acc, games: r.games, server: true }, b.dataset.format)
                .catch(fail).then(function () { b.disabled = false; });
            };
          });
          box.querySelectorAll('[data-code]').forEach(function (b) {
            b.onclick = function () {
              /* two-step: first click asks for a reason, second click applies it */
              var i = b.previousElementSibling;
              if (!i) { i = document.createElement('input'); i.placeholder = 'Reason'; i.maxLength = 200; b.parentNode.insertBefore(i, b); i.focus(); return; }
              try { A.guard(); } catch (e) { return fail(e); }
              TM.Online.adminCertificateSet(b.dataset.code, b.dataset.to === 'true', i.value).then(load).catch(fail);
            };
          });
        }).catch(fail);
      }
      el.querySelector('button').onclick = load; load();
    } });
  });
  A.register({ title: 'Security history', icon: 'shield-halved', render: function (el) {
    var online = A.mode() === 'online' && A.online;
    el.innerHTML = '<div class="panel"><h2>' + I('shield-halved') + ' Security history</h2><p class="small muted">' + (online ? 'Admin sign-ins, sign-outs and refused accounts from the server. Wrong passwords appear in the Supabase Auth logs.' : 'Sign-in events stored in this browser only.') + '</p><div style="overflow-x:auto">Loading…</div></div>';
    var box = el.querySelector('div div');
    Promise.resolve(online ? TM.Online.securityHistory() : TM.ls.get('tm_security_log', [])).then(function (rows) {
      box.innerHTML = '<table class="table"><tr><th>When</th><th>Account</th><th>Event</th></tr>' + rows.map(function (r) {
        return '<tr><td>' + esc(new Date(r.at).toLocaleString()) + '</td><td>' + esc(r.email) + '</td><td>' + esc(r.event) + '</td></tr>'; }).join('') + '</table>';
    }).catch(function (e) { box.textContent = e.message; });
  } });
})(window.TM);
