/* V2 screens and panels. Logic lives in progress.js (tested). This file only draws and wires the UI.
   Adds: analytics, keyboard heatmap, learning path, goals, comparison, seasons, certificates (profile);
   custom tests, playlists, special challenges, ghost replay, Urdu typing (modes);
   accessibility and language (settings); offline support (service worker). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var F = TM.Feat;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return TM.esc(s); }
  function I(n) { return TM.icon(n); }
  function back() { return '<button class="btn sm back" data-back>' + I('arrow-left') + ' Back</button>'; }
  function wireBack(root) { $$('[data-back]', root).forEach(function (b) { b.onclick = function () { TM.back(); }; }); }
  function pct(x) { return Math.round(x) + '%'; }
  function fmtDate(t) { return new Date(t).toLocaleString(); }
  function player() { return TM.Store.player(); }
  function save() { TM.Store.save(); }

  /* ================= ACCESSIBILITY & LANGUAGE (device settings) ================= */
  var A11Y_DEFAULT = { highContrast: false, uiScale: 100, wideSpacing: false, noBackground: false, language: 'en' };
  F.a11y = function () { return TM.merge(A11Y_DEFAULT, TM.ls.get('tm_a11y', null)); };
  F.saveA11y = function (a) { TM.ls.set('tm_a11y', a); F.applyA11y(); };
  F.applyA11y = function () {
    var a = F.a11y(), root = document.documentElement, b = document.body;
    root.classList.toggle('a11y-hc', !!a.highContrast);
    root.classList.toggle('a11y-wide', !!a.wideSpacing);
    root.classList.toggle('a11y-nobg', !!a.noBackground);
    root.setAttribute('lang', a.language === 'ur' ? 'ur' : 'en');
    root.setAttribute('dir', a.language === 'ur' ? 'rtl' : 'ltr');
    if (b && F.translate) F.translate();
    if (b) b.style.zoom = (a.uiScale / 100) || 1;
  };
  /* Small Urdu glossary for the main menu (English stays the default). */
  var UR = { 'Game Modes': 'گیم موڈز', 'Learn Typing': 'ٹائپنگ سیکھیں', 'Finger Training': 'انگلیوں کی تربیت', 'Leaderboard': 'لیڈر بورڈ',
    'Achievements': 'کامیابیاں', 'Player Profile': 'پروفائل', 'Rewards & Shop': 'انعامات اور دکان', 'Settings': 'ترتیبات', 'Admin Login': 'ایڈمن لاگ ان',
    'Custom Tests': 'اپنے ٹیسٹ', 'Playlists': 'پلے لسٹس', 'Special Challenges': 'خاص چیلنجز', 'Ghost Replay': 'گھوسٹ ری پلے', 'Urdu Typing': 'اردو ٹائپنگ' };
  'Home:ہوم|Back:واپس|Start:شروع کریں|Play:کھیلیں|Save:محفوظ کریں|Cancel:منسوخ کریں|Close:بند کریں|OK:ٹھیک ہے|Yes:ہاں|No:نہیں|Retry:دوبارہ کوشش|Play Again:دوبارہ کھیلیں|Next:اگلا|Pause:وقفہ|Resume:جاری رکھیں|Quit:چھوڑیں|Profile:پروفائل|Language:زبان|Easy:آسان|Medium:درمیانہ|Hard:مشکل|Accuracy:درستگی|Time:وقت|Score:اسکور|Level:لیول|Coins:سکے|Name:نام|Friends:دوست|Classroom:کلاس روم|Tournaments:ٹورنامنٹ|Certificates:اسناد|Download backup:بیک اپ ڈاؤن لوڈ کریں|Save to cloud:کلاؤڈ میں محفوظ کریں|Restore from cloud:کلاؤڈ سے بحال کریں|Sign in:سائن ان|Sign out:سائن آؤٹ'.split('|').forEach(function (p) { var i = p.indexOf(':'); UR[p.slice(0, i)] = p.slice(i + 1); });
  function translateMenu(root) {
    var ur = F.a11y().language === 'ur', w = document.createTreeWalker(root || document.body, 4), n;
    while ((n = w.nextNode())) {
      if (!n.parentElement || !n.parentElement.closest('button,a,h1,h2,h3,h4,th,label,.tile b,.mode .t')) continue;
      var t = n.nodeValue.trim();
      if (ur && UR.hasOwnProperty(t)) { n.tmEn = n.nodeValue; n.nodeValue = n.nodeValue.replace(t, UR[t]); }
      else if (!ur && n.tmEn) { n.nodeValue = n.tmEn; n.tmEn = null; }
    }
  }
  F.translate = translateMenu;
  /* Screens, dialogs and toasts are rendered later, so translate them as they appear. */
  if (window.MutationObserver) new MutationObserver(function () { if (F.a11y().language === 'ur') translateMenu(); })
    .observe(document.documentElement, { childList: true, subtree: true });

  /* ================= PROFILE EXTRAS ================= */
  function heatColor(rate) {
    if (rate === null) return 'rgba(255,255,255,.07)';
    var k = Math.min(rate / 15, 1); return 'hsl(' + Math.round(130 - k * 130) + ',70%,' + Math.round(40 - k * 8) + '%)';
  }
  function heatmapHtml(p) {
    var c = F.keyCounts(p);
    return F.KB_ROWS.map(function (row, i) {
      return '<div class="hm-row" style="margin-left:' + (i * 18) + 'px">' + row.split('').map(function (ch) {
        var e = c[ch], rate = F.keyRate(c, ch);
        var tip = e ? (ch + ': ' + (rate === null ? 'not enough presses yet' : TM.round(rate * 100, 1) + '% wrong (' + e.err + ' of ' + e.tot + ')')) : ch + ': no data yet';
        return '<span class="hm-k" title="' + esc(tip) + '" style="background:' + heatColor(rate) + '">' + esc(ch) + '</span>';
      }).join('') + '</div>';
    }).join('') + '<div class="hm-row" style="margin-left:' + (4 * 18) + 'px"><span class="hm-k hm-space" style="background:' + heatColor(F.keyRate(c, ' ')) + '" title="Space">Space</span></div>';
  }

  function analyticsHtml(p) {
    var all = F.summarize(F.validSessions(p)), days = F.dailySeries(p, 14), maxW = Math.max.apply(null, [20].concat(days.map(function (d) { return d.wpm; })));
    var rows = days.filter(function (d) { return d.games > 0; }).map(function (d) {
      return '<tr><td>' + d.day + '</td><td>' + d.games + '</td><td><div class="bar" style="width:160px;height:8px"><i style="width:' + Math.round(d.wpm / maxW * 100) + '%"></i></div> <b>' + d.wpm + '</b> WPM</td><td>' + d.acc + '%</td></tr>';
    }).join('');
    return '<div class="hud">' + stat('Valid games', all.games) + stat('Avg WPM', all.avgWpm) + stat('Best WPM', all.bestWpm) + stat('Avg accuracy', all.avgAcc + '%') +
      stat('Wrong keys', all.errorRate + '%') + stat('Backspaces / 100 chars', all.backPer100) + '</div>' +
      (rows ? '<div style="overflow:auto;margin-top:10px"><table class="t"><tr><th>Day</th><th>Games</th><th>Average speed</th><th>Accuracy</th></tr>' + rows + '</table></div>'
        : '<p class="muted">Play a few games to see your daily report.</p>') +
      '<p class="small muted">Games flagged by anti-cheat are not counted here.</p>';
  }
  function stat(l, v) { return '<div class="stat"><small>' + l + '</small><b>' + v + '</b></div>'; }

  function goalsHtml(p) {
    var g = F.goalStatus(p);
    function bar(it) { return '<div class="goal"><div class="row" style="justify-content:space-between"><span>' + esc(it.label) + '</span><b>' + it.cur + ' / ' + it.target + (it.done ? ' ' + E_('2705') : '') + '</b></div><div class="bar" style="height:8px"><i style="width:' + it.pct + '%"></i></div></div>'; }
    return '<div class="grid g2"><div><h3>Today</h3>' + g.daily.map(bar).join('') + '</div><div><h3>This week</h3>' + g.weekly.map(bar).join('') + '</div></div>' +
      '<button class="btn sm" id="pf-goals" style="margin-top:10px">' + I('sliders') + ' Change my goals</button>';
  }
  function E_(c) { return TM.emoji(c); }

  function compareHtml(a, b, la, lb) {
    var rows = [['Games', 'games'], ['Average WPM', 'avgWpm'], ['Best WPM', 'bestWpm'], ['Average accuracy %', 'avgAcc'], ['Wrong keys %', 'errorRate'], ['Backspaces per 100 chars', 'backPer100']];
    return '<table class="t"><tr><th>Measure</th><th>' + esc(la) + '</th><th>' + esc(lb) + '</th><th>Change</th></tr>' + rows.map(function (r) {
      var x = a[r[1]], y = b[r[1]], d = TM.round(x - y, 1), lowerBetter = r[1] === 'errorRate' || r[1] === 'backPer100';
      var good = lowerBetter ? d < 0 : d > 0, sign = d > 0 ? '+' : '';
      return '<tr><td>' + r[0] + '</td><td>' + x + '</td><td>' + y + '</td><td style="color:' + (d === 0 ? 'inherit' : good ? 'var(--good,#4ade80)' : 'var(--bad,#f87171)') + '">' + (d === 0 ? '—' : sign + d) + '</td></tr>';
    }).join('') + '</table>';
  }
  function comparisonPanel(p, choice) {
    var r = F.ranges(), pair;
    if (choice === 'month') pair = F.compareRanges(p, r.thisMonth, r.lastMonth);
    else if (choice === 'last10') pair = F.compareLastN(p, 10);
    else pair = F.compareRanges(p, r.thisWeek, r.lastWeek);
    return compareHtml(pair.a, pair.b, pair.aLabel, pair.bLabel);
  }

  function seasonHtml(p) {
    var now = Date.now(), wFrom = F.startOfWeek(now), prevFrom = F.startOfWeek(now - 7 * F.DAY);
    var all = TM.Store.allPlayers(), board = F.seasonBoard(all, wFrom).slice(0, 6), prev = F.seasonBoard(all, prevFrom);
    var awarded = F.closeSeason(p, prev, prevFrom, p.id || TM.Store.activeId());
    if (awarded) { save(); TM.toast(I('trophy') + ' Last week’s season winner: +' + awarded.coins + ' coins', 'good', 4500); }
    var rows = board.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(x.name) + (x.id === TM.Store.activeId() ? ' (you)' : '') + '</td><td><b>' + x.points + '</b> XP</td></tr>'; }).join('');
    return '<p class="small muted">Season = one week (Monday to Sunday). Points are the XP you earned. This board only includes players on this device; online seasons need the online mode.</p>' +
      (rows ? '<table class="t"><tr><th>#</th><th>Player</th><th>Points this week</th></tr>' + rows + '</table>' : '<p class="muted">No games this week yet.</p>') +
      '<p class="small muted" style="margin-top:8px">Season winner (top on this device) gets ' + F.SEASON_REWARD + ' coins, once per week.</p>';
  }

  /* ---- certificate (drawn on a canvas, from real results only) ---- */
  function certCode() { return Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  /* Link printed on server-issued certificates; verify.html reads the code from the query string. */
  F.verifyUrl = function (code) { return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'verify.html?code=' + encodeURIComponent(code); };
  F.drawCertificate = function (c) {
    var cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1131; var x = cv.getContext('2d');
    var g = x.createLinearGradient(0, 0, 1600, 1131); g.addColorStop(0, '#0b1026'); g.addColorStop(1, '#1d1b4a');
    x.fillStyle = g; x.fillRect(0, 0, 1600, 1131);
    x.strokeStyle = '#fbbf24'; x.lineWidth = 14; x.strokeRect(40, 40, 1520, 1051);
    x.textAlign = 'center'; x.fillStyle = '#fbbf24'; x.font = 'bold 92px Georgia, serif'; x.fillText('Certificate of Achievement', 800, 230);
    x.fillStyle = '#e8ecff'; x.font = '42px Georgia, serif'; x.fillText('This certifies that', 800, 330);
    x.fillStyle = '#ffffff'; x.font = 'bold 110px Georgia, serif'; x.fillText(c.name, 800, 470);
    x.fillStyle = '#e8ecff'; x.font = '40px Georgia, serif';
    x.fillText('has completed ' + F.CERT.minGames + ' typing games with ' + F.CERT.minAcc + '%+ accuracy', 800, 580);
    x.fillText('and reached ' + c.wpm + ' words per minute (best) at ' + c.acc + '% average accuracy.', 800, 640);
    x.font = '34px Georgia, serif'; x.fillStyle = '#c7d2fe';
    x.fillText('Issued ' + c.date + '   ·   Certificate ID ' + c.id, 800, 840);
    if (c.server) { x.fillText('Verify this certificate online at', 800, 900); x.fillStyle = '#fbbf24'; x.font = '30px Georgia, serif'; x.fillText(F.verifyUrl(c.id), 800, 950); }
    else { x.fillText('Typing Master – results recorded on this device (not verifiable online)', 800, 900); }
    return cv;
  };
  function certPanel(p) {
    var cp = F.certProgress(p);
    var prog = cp.eligible ? '<p><b>' + E_('1f3c6') + ' You are eligible.</b> Best speed ' + cp.bestWpm + ' WPM, average accuracy ' + cp.avgAcc + '%.</p>' +
      '<button class="btn primary sm" id="pf-cert">' + I('award') + ' Create my certificate</button>' +
        (TM.Online.configured() && !TM.Online.user() ? '<p class="small muted">Sign in first to get a certificate that anyone can verify online.</p>' : '') :
      '<p class="muted">Requirements: ' + F.CERT.minGames + ' games with ' + F.CERT.minAcc + '%+ accuracy and ' + F.CERT.minChars + '+ characters each, and one of them at ' + F.CERT.minWpm + ' WPM or more.</p>' +
      '<div class="bar" style="height:8px"><i style="width:' + Math.round(cp.qualifying / F.CERT.minGames * 100) + '%"></i></div>' +
      '<p class="small">' + cp.qualifying + ' / ' + F.CERT.minGames + ' qualifying games' + (cp.needWpm ? ' · best qualifying speed ' + cp.bestWpm + ' WPM (need ' + F.CERT.minWpm + ')' : '') + '</p>';
    var list = (p.certs || []).map(function (c, i) { return '<div class="row" style="justify-content:space-between"><span>' + esc(c.name) + ' · ' + esc(c.date) + ' · ' + esc(c.id) + '</span><button class="btn sm" data-cert="' + i + '">' + I('file-export') + ' Download</button></div>'; }).join('');
    return prog + (list ? '<h3 style="margin-top:12px">Your certificates</h3>' + list : '');
  }
  function localCert(p, n) {
    var cp = F.certProgress(p), best = F.validSessions(p).slice(0, 10).reduce(function (a, s) { return Math.max(a, s.wpm); }, 0);
    return { id: certCode(), name: n, date: TM.today(), wpm: Math.max(cp.bestWpm, best), acc: cp.avgAcc, server: false };
  }
  function wireCerts(root, p) {
    var b = $('#pf-cert', root);
    if (b) b.onclick = function () {
      var m = TM.modal('<h2>' + I('award') + ' Certificate</h2><p class="muted">Type the name to print on your certificate.</p><input type="text" id="ce-n" maxlength="40" value="' + esc(p.name) + '" autofocus>' +
        '<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="ce-ok">Create</button></div>');
      m.querySelector('#ce-ok').onclick = function () {
        var n = TM.valid.text(m.querySelector('#ce-n').value, 1, 40); if (!n) return TM.toast('Please type a name.', 'bad');
        function finish(rec) {
          if (!(p.certs || []).some(function (c) { return c.id === rec.id; })) p.certs = (p.certs || []).concat([rec]);
          save(); TM.closeModal(); F.downloadCert(rec); TM.go('profile', null, { back: true });
        }
        if (!TM.Online.configured()) return finish(localCert(p, n));
        TM.Online.ready().then(function () {
          if (!TM.Online.user()) return finish(localCert(p, n));
          return TM.Online.certificateIssue(n).then(function (r) {
            finish({ id: r.code, name: r.name, date: r.issued_on, wpm: r.wpm, acc: r.acc, server: true });
          }).catch(function (e) { TM.toast(I('triangle-exclamation') + ' ' + esc(e.message || 'Not eligible yet.'), 'bad', 5000); });
        }).catch(function () { finish(localCert(p, n)); });
      };
    };
    $$('[data-cert]', root).forEach(function (x) { x.onclick = function () { F.downloadCert(p.certs[Number(x.getAttribute('data-cert'))]); }; });
  }
  F.downloadCert = function (rec) {
    var cv = F.drawCertificate(rec); cv.toBlob(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'certificate-' + rec.id + '.png';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }, 'image/png');
  };

  function pathHtml(p) {
    var steps = F.pathSteps(p), r = F.recommend(p);
    return '<p>' + esc(r.why) + '</p><p class="small">Suggested level: <b>' + esc(r.level) + '</b></p>' +
      steps.map(function (s, i) { return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + (i + 1) + '. ' + esc(s.title) + '</b><br><small class="muted">' + esc(s.detail) + '</small></span>' +
        '<button class="btn sm primary" data-step="' + s.action + '"' + (s.enabled ? '' : ' disabled') + '>' + I('play') + ' Start</button></div>'; }).join('');
  }
  function startStep(action) {
    var parts = action.split(':'), kind = parts[0];
    if (kind === 'drill') {
      var weak = F.weakKeys(player(), 6).map(function (w) { return w.key; });
      return TM.Run.start(runCfg('Drill: weak keys', 'Words that contain your weakest keys', F.drillText(weak, 30), 'intermediate', 'keyboard'));
    }
    if (kind === 'words') return TM.Run.start(runCfg('Words · ' + parts[1], 'Practice words', TM.Texts.words(parts[1], 30), parts[1], 'keyboard'));
    if (kind === 'sentences') return TM.Run.start(runCfg('Sentences · ' + parts[1], 'Practice sentences', TM.Texts.sentences(parts[1], 3).join(' '), levelOf(parts[1]), 'spell-check'));
    if (kind === 'paragraph') return TM.Run.start(runCfg('Paragraph · ' + parts[1], 'Practice paragraph', TM.Texts.paragraph(parts[1]), levelOf(parts[1]), 'paragraph'));
  }
  function levelOf(d) { return { easy: 'beginner', medium: 'intermediate', hard: 'advanced', beginner: 'beginner', intermediate: 'intermediate', advanced: 'advanced' }[d] || 'beginner'; }
  function runCfg(title, sub, text, difficulty, icon, extra) {
    return TM.merge({ mode: 'practice', title: title, icon: icon || 'keyboard', text: text, difficulty: difficulty, photo: 'assets/img/park.jpg', backTo: 'profile', sub: sub }, extra || {});
  }

  /* profile additions: wrap the original screen and append panels below it */
  TM.register('profile', (function (orig) {
    return function (root, prm) {
      orig(root, prm);
      var p = player(); if (!p) return;
      var cmpChoice = (prm && prm.cmp) || 'week';
      var extra = document.createElement('div');
      extra.className = 'feat-extra';
      extra.innerHTML =
        '<div class="grid g2" style="margin-top:16px">' +
          '<div class="panel"><h2>' + I('chart-line') + ' Advanced analytics</h2>' + analyticsHtml(p) + '</div>' +
          '<div class="panel"><h2>' + I('keyboard') + ' Keyboard heatmap</h2><p class="small muted">Red keys are the ones you press wrong most often. Green keys are accurate.</p><div class="hm">' + heatmapHtml(p) + '</div></div>' +
        '</div>' +
        '<div class="grid g2" style="margin-top:16px">' +
          '<div class="panel"><h2>' + I('route') + ' Smart learning path</h2>' + pathHtml(p) + '</div>' +
          '<div class="panel"><h2>' + I('bullseye') + ' Personal goals</h2>' + goalsHtml(p) + '</div>' +
        '</div>' +
        '<div class="grid g2" style="margin-top:16px">' +
          '<div class="panel"><h2>' + I('chart-column') + ' Performance comparison</h2>' +
            '<div class="row"><select id="pf-cmp"><option value="week"' + (cmpChoice === 'week' ? ' selected' : '') + '>This week vs last week</option><option value="month"' + (cmpChoice === 'month' ? ' selected' : '') + '>This month vs last month</option><option value="last10"' + (cmpChoice === 'last10' ? ' selected' : '') + '>Last 10 games vs the 10 before</option></select></div>' +
            '<div id="pf-cmp-out" style="margin-top:10px">' + comparisonPanel(p, cmpChoice) + '</div></div>' +
          '<div class="panel"><h2>' + I('trophy') + ' Weekly season</h2><div id="pf-season">' + seasonHtml(p) + '</div></div>' +
        '</div>' +
        '<div class="grid g2" style="margin-top:16px">' +
          '<div class="panel"><h2>' + I('award') + ' Certificate</h2>' + certPanel(p) + '</div>' +
          '<div class="panel"><h2>' + I('clock') + ' Ghost replay</h2><p class="small muted">Replay two of your past runs side by side.</p>' +
            '<button class="btn sm" data-go-tool="replay">' + I('play') + ' Open replay</button></div>' +
        '</div>' +
        '<div class="panel" style="margin-top:16px"><h2>' + I('floppy-disk') + ' Cloud backup</h2>' + (F.cloudPanel ? F.cloudPanel() : '') + '</div>';
      root.appendChild(extra);
      $$('[data-step]', extra).forEach(function (b) { b.onclick = function () { startStep(b.getAttribute('data-step')); }; });
      $('#pf-cmp', extra).onchange = function () { $('#pf-cmp-out', extra).innerHTML = comparisonPanel(p, this.value); };
      var gb = $('#pf-goals', extra); if (gb) gb.onclick = function () { goalsModal(p); };
      wireCerts(extra, p);
      if (F.wireCloud) F.wireCloud(extra);
      $$('[data-go-tool]', extra).forEach(function (b) { b.onclick = function () { TM.go(b.getAttribute('data-go-tool')); }; });
      translateMenu(root);
    };
  })(TM.screens.profile));

  function goalsModal(p) {
    var g = p.goals || {}, d = g.daily || {}, w = g.weekly || {};
    var m = TM.modal('<h2>' + I('bullseye') + ' Personal goals</h2><p class="muted small">Goals reset every day or every week. Progress is counted from your valid games.</p>' +
      '<div class="grid g2" style="gap:8px">' + [['dg', 'Games per day', d.games], ['dc', 'Correct characters per day', d.chars], ['wg', 'Games per week', w.games], ['wc', 'Correct characters per week', w.chars], ['ww', 'Best WPM per week', w.wpm]]
        .map(function (r) { return '<label class="f">' + r[1] + '<input type="number" min="0" max="100000" id="' + r[0] + '" value="' + (r[2] || 0) + '"></label>'; }).join('') + '</div>' +
      '<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="gl-ok">Save goals</button></div>');
    m.querySelector('#gl-ok').onclick = function () {
      function n(id) { var v = Math.round(Number(m.querySelector('#' + id).value)); return isFinite(v) && v >= 0 ? Math.min(v, 100000) : 0; }
      p.goals = { daily: { games: n('dg'), chars: n('dc') }, weekly: { games: n('wg'), chars: n('wc'), wpm: n('ww') } };
      save(); TM.closeModal(); TM.toast(I('check') + ' Goals saved', 'good'); TM.go('profile', null, { back: true });
    };
  }

  /* ================= PRACTICE TOOLS on the Game Modes screen ================= */
  TM.register('modes', (function (orig) {
    return function (root, prm) {
      orig(root, prm);
      var tools = document.createElement('div');
      tools.className = 'panel'; tools.style.marginTop = '16px';
      tools.innerHTML = '<h2>' + I('layer-group') + ' Practice tools</h2><div class="grid g2">' +
        [['mistakes', 'pen', 'Mistake Review', 'Practise the words you get wrong'],
         ['customs', 'pen', 'Custom Tests', 'Write your own text, share it with a code'],
         ['playlists', 'list', 'Playlists', 'Group practice texts into a course'],
         ['challenges', 'trophy', 'Special Challenges', 'Five challenges with real scoring'],
         ['replay', 'clock', 'Ghost Replay', 'Compare two past runs side by side'],
         ['urdu', 'globe', 'Urdu Typing', 'Urdu sentences, right-to-left'],
         ['tournaments', 'trophy', 'Global Tournaments', 'Official timed races (online)'],
         ['classes', 'users', 'Classroom', 'Teacher assignments and student progress (online)'],
         ['friends', 'circle-user', 'Friends', 'Add friends with a code (online)'],
         ['spectate', 'eye', 'Spectate a Race', 'Watch a live race room, read only (online)']]
        .map(function (t) { return '<button class="tool-tile" data-tool="' + t[0] + '">' + I(t[1]) + '<b>' + t[2] + '</b><small>' + t[3] + '</small></button>'; }).join('') + '</div>';
      root.appendChild(tools);
      $$('[data-tool]', tools).forEach(function (b) { b.onclick = function () {
        var k = b.getAttribute('data-tool');
        if (k === 'urdu') return startUrdu();
        TM.go(k);
      }; });
      translateMenu(root);
    };
  })(TM.screens.modes));

  /* ================= CUSTOM TESTS ================= */
  var TEST_PREFIX = 'TMTEST1.';
  F.encodeTest = function (t) { return TEST_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, n: t.name, t: t.text })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  F.decodeTest = function (code) {
    code = String(code || '').trim();
    if (code.indexOf(TEST_PREFIX) !== 0) throw new Error('This is not a Typing Master test code.');
    var b64 = code.slice(TEST_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'); while (b64.length % 4) b64 += '=';
    var o = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!o || o.v !== 1 || typeof o.n !== 'string' || typeof o.t !== 'string') throw new Error('The test code is damaged.');
    var name = TM.valid.text(o.n, 1, 40), text = o.t.replace(/\s+/g, ' ').trim();
    if (!name || text.length < 20 || text.length > 2000) throw new Error('The test needs a name and 20–2000 characters.');
    return { name: name, text: text };
  };
  /* ---------- mistake review ---------- */
  TM.Mistakes = {
    add: function (words) {
      var p = TM.Store.player(); if (!p) return;
      var m = p.missedWords || {};
      words.forEach(function (w) { if (w.length <= 30) m['_' + w] = (m['_' + w] || 0) + 1; });
      p.missedWords = {}; Object.keys(m).sort(function (x, y) { return m[y] - m[x]; }).slice(0, 100).forEach(function (k) { p.missedWords[k] = m[k]; });
      TM.Store.save();
    },
    top: function (p, n) { var m = p.missedWords || {}; return Object.keys(m).sort(function (x, y) { return m[y] - m[x]; }).slice(0, n).map(function (k) { return { word: k.slice(1), count: m[k] }; }); }
  };
  TM.register('mistakes', function (root) {
    var p = player(), list = TM.Mistakes.top(p, 20);
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('pen') + ' Mistake Review</h2><p>Words where you pressed a wrong key, most frequent first.</p></div><div class="panel">' +
      (list.length ? '<table class="t">' + list.map(function (r) { return '<tr><td><b>' + esc(r.word) + '</b></td><td>' + r.count + ' times</td></tr>'; }).join('') + '</table><button class="btn primary" id="mr-go">Practise these words</button> <button class="btn" id="mr-clear">Clear list</button>' : '<p class="muted">No mistakes recorded yet. Play a typing run first.</p>') + '</div>';
    $$('[data-back]', root).forEach(function (b) { b.onclick = function () { TM.go('modes', null, { back: true }); }; });
    if (!list.length) return;
    $('#mr-go', root).onclick = function () {
      var words = list.slice(0, 10).map(function (r) { return r.word; }), t = words.concat(words.slice().reverse()).join(' ');
      TM.Run.start(runCfg('Mistake Review', 'Your missed words', t, 'intermediate', 'pen', { mode: 'custom' }));
    };
    $('#mr-clear', root).onclick = function () { p.missedWords = {}; save(); TM.go('mistakes'); };
  });

  TM.register('customs', function (root) {
    var p = player(), list = p.customTests || [];
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('pen') + ' Custom Tests</h2><p>Write a test, play it, or share it. A share code can be pasted into another device.</p></div>' +
      '<div class="grid g2"><div class="panel"><h2>New test</h2>' +
        '<label class="f">Name<input type="text" id="ct-n" maxlength="40" placeholder="e.g. My spelling words"></label>' +
        '<label class="f" style="margin-top:8px">Text (20–2000 characters)<textarea id="ct-t" rows="6" maxlength="2000" placeholder="Type or paste the text you want to practise"></textarea></label>' +
        '<p id="ct-e" class="small" style="color:var(--bad,#f87171)"></p><button class="btn primary" id="ct-add">' + I('plus') + ' Save test</button></div>' +
      '<div class="panel"><h2>Import a shared test</h2><label class="f">Paste the code<textarea id="ct-code" rows="4" placeholder="TMTEST1...."></textarea></label>' +
        '<button class="btn" id="ct-imp" style="margin-top:8px">' + I('file-import') + ' Import</button></div></div>' +
      '<div class="panel" style="margin-top:16px"><h2>My tests (' + list.length + ')</h2>' + (list.length ? list.map(function (t, i) {
        return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + esc(t.name) + '</b><br><small class="muted">' + t.text.length + ' characters · ' + fmtDate(t.created) + '</small></span>' +
          '<span class="row"><button class="btn sm primary" data-play="' + i + '">' + I('play') + ' Play</button><button class="btn sm" data-share="' + i + '">' + I('copy') + ' Share</button><button class="btn sm danger" data-del="' + i + '">' + I('trash') + '</button></span></div>';
      }).join('') : '<p class="muted">No custom tests yet.</p>') + '</div>';
    wireBack(root);
    $('#ct-add', root).onclick = function () {
      var n = TM.valid.text($('#ct-n', root).value, 1, 40), t = $('#ct-t', root).value.replace(/\s+/g, ' ').trim(), e = $('#ct-e', root);
      if (!n) return e.textContent = 'Give the test a name (1–40 characters).';
      if (t.length < 20) return e.textContent = 'The text needs at least 20 characters.';
      p.customTests = (p.customTests || []).concat([{ id: TM.uid(), name: n, text: t, created: Date.now() }]); save(); TM.toast(I('check') + ' Test saved', 'good'); TM.go('customs', null, { back: true });
    };
    $('#ct-imp', root).onclick = function () {
      try { var d = F.decodeTest($('#ct-code', root).value); p.customTests = (p.customTests || []).concat([{ id: TM.uid(), name: d.name, text: d.text, created: Date.now(), imported: true }]); save(); TM.toast(I('check') + ' Test imported', 'good'); TM.go('customs', null, { back: true }); }
      catch (err) { TM.toast(esc(err.message), 'bad'); }
    };
    $$('[data-play]', root).forEach(function (b) { b.onclick = function () { var t = list[Number(b.getAttribute('data-play'))]; TM.Run.start(runCfg(t.name, 'Your own test', t.text, 'intermediate', 'pen', { mode: 'custom', backTo: 'customs' })); }; });
    $$('[data-share]', root).forEach(function (b) { b.onclick = function () {
      var t = list[Number(b.getAttribute('data-share'))], code = F.encodeTest(t);
      var m = TM.modal('<h2>' + I('copy') + ' Share “' + esc(t.name) + '”</h2><p class="muted small">Copy this code and paste it into Import on another device.</p><textarea id="sh-c" rows="5" readonly>' + esc(code) + '</textarea>' +
        '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" id="sh-copy">' + I('copy') + ' Copy</button></div>');
      m.querySelector('#sh-copy').onclick = function () { var ta = m.querySelector('#sh-c'); ta.select(); try { document.execCommand('copy'); TM.toast(I('check') + ' Copied', 'good'); } catch (x) { TM.toast('Select the code and copy it by hand.', 'bad'); } };
    }; });
    $$('[data-del]', root).forEach(function (b) { b.onclick = function () { TM.confirm('Delete this test?', function () { p.customTests.splice(Number(b.getAttribute('data-del')), 1); save(); TM.go('customs', null, { back: true }); }); }; });
  });

  /* ================= PLAYLISTS ================= */
  function presetItems() {
    var out = [];
    ['words', 'sentences', 'paragraph'].forEach(function (k) {
      ['beginner', 'intermediate', 'advanced'].forEach(function (l) { out.push({ kind: 'preset', preset: k, level: l, label: { words: 'Words', sentences: 'Sentences', paragraph: 'Paragraph' }[k] + ' · ' + l }); });
    });
    return out;
  }
  function itemText(it, p) {
    if (it.kind === 'custom') { var c = (p.customTests || []).filter(function (t) { return t.id === it.ref; })[0]; return c ? { title: c.name, text: c.text } : null; }
    var d = { beginner: 'easy', intermediate: 'medium', advanced: 'hard' }[it.level];
    if (it.preset === 'words') return { title: 'Words · ' + it.level, text: TM.Texts.words(it.level, 30) };
    if (it.preset === 'sentences') return { title: 'Sentences · ' + it.level, text: TM.Texts.sentences(d, 3).join(' ') };
    return { title: 'Paragraph · ' + it.level, text: TM.Texts.paragraph(d) };
  }
  TM.register('playlists', function (root, prm) {
    var p = player(), lists = p.playlists || [], open = prm && prm.id ? lists.filter(function (x) { return x.id === prm.id; })[0] : null;
    if (open) return playlistDetail(root, p, open);
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('list') + ' Playlists</h2><p>Put practice texts in order and work through them.</p></div>' +
      '<div class="panel"><h2>New playlist</h2><div class="row"><input type="text" id="pl-n" maxlength="40" placeholder="Playlist name"><button class="btn primary" id="pl-add">' + I('plus') + ' Create</button></div><p id="pl-e" class="small" style="color:var(--bad,#f87171)"></p></div>' +
      '<div class="grid g2" style="margin-top:16px">' + (lists.length ? lists.map(function (x) {
        var done = Object.keys(x.done || {}).length;
        return '<div class="panel"><h2>' + esc(x.name) + '</h2><p class="muted">' + x.items.length + ' items · ' + done + ' done</p><button class="btn sm primary" data-open="' + x.id + '">' + I('play') + ' Open</button></div>';
      }).join('') : '<p class="muted">No playlists yet.</p>') + '</div>';
    wireBack(root);
    $('#pl-add', root).onclick = function () {
      var n = TM.valid.text($('#pl-n', root).value, 1, 40); if (!n) return $('#pl-e', root).textContent = 'Give the playlist a name.';
      p.playlists = lists.concat([{ id: TM.uid(), name: n, items: [], done: {}, created: Date.now() }]); save(); TM.go('playlists', null, { back: true });
    };
    $$('[data-open]', root).forEach(function (b) { b.onclick = function () { TM.go('playlists', { id: b.getAttribute('data-open') }); }; });
  });
  function playlistDetail(root, p, pl) {
    var custom = p.customTests || [], opts = presetItems().map(function (it, i) { return '<option value="preset:' + i + '">' + it.label + '</option>'; })
      .concat(custom.map(function (t) { return '<option value="custom:' + t.id + '">Custom · ' + esc(t.name) + '</option>'; })).join('');
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('list') + ' ' + esc(pl.name) + '</h2></div>' +
      '<div class="panel"><div class="row"><select id="pl-add-sel">' + opts + '</select><button class="btn sm" id="pl-add-it">' + I('plus') + ' Add to playlist</button>' +
      '<button class="btn sm danger" id="pl-rm" style="margin-left:auto">' + I('trash') + ' Delete playlist</button></div></div>' +
      '<div class="panel" style="margin-top:16px">' + (pl.items.length ? pl.items.map(function (it, i) {
        var isDone = !!(pl.done || {})[it.id], t = itemText(it, p);
        return '<div class="row" style="justify-content:space-between;margin:8px 0"><span>' + (isDone ? E_('2705') : (i + 1) + '.') + ' <b>' + esc(t ? t.title : 'Removed test') + '</b></span>' +
          '<span class="row"><button class="btn sm primary" data-run="' + i + '"' + (t ? '' : ' disabled') + '>' + I('play') + ' Play</button><button class="btn sm" data-up="' + i + '">↑</button><button class="btn sm danger" data-rm="' + i + '">' + I('trash') + '</button></span></div>';
      }).join('') : '<p class="muted">Add practice texts above. Each one you finish is ticked off.</p>') +
      (pl.items.length ? '<button class="btn sm" id="pl-reset" style="margin-top:10px">Reset progress</button>' : '') + '</div>';
    wireBack(root);
    $('#pl-add-it', root).onclick = function () {
      var v = $('#pl-add-sel', root).value, parts = v.split(':'), it = parts[0] === 'custom' ? { id: TM.uid(), kind: 'custom', ref: parts[1] } : Object.assign({ id: TM.uid() }, presetItems()[Number(parts[1])]);
      pl.items = pl.items.concat([it]); save(); TM.go('playlists', { id: pl.id }, { back: true });
    };
    $('#pl-rm', root).onclick = function () { TM.confirm('Delete this playlist?', function () { p.playlists = p.playlists.filter(function (x) { return x.id !== pl.id; }); save(); TM.go('playlists', null, { back: true }); }); };
    $$('[data-rm]', root).forEach(function (b) { b.onclick = function () { pl.items.splice(Number(b.getAttribute('data-rm')), 1); save(); TM.go('playlists', { id: pl.id }, { back: true }); }; });
    $$('[data-up]', root).forEach(function (b) { b.onclick = function () { var i = Number(b.getAttribute('data-up')); if (i > 0) { var t = pl.items[i]; pl.items[i] = pl.items[i - 1]; pl.items[i - 1] = t; save(); TM.go('playlists', { id: pl.id }, { back: true }); } }; });
    var rs = $('#pl-reset', root); if (rs) rs.onclick = function () { pl.done = {}; save(); TM.go('playlists', { id: pl.id }, { back: true }); };
    $$('[data-run]', root).forEach(function (b) { b.onclick = function () {
      var it = pl.items[Number(b.getAttribute('data-run'))], t = itemText(it, p);
      TM.Run.start(runCfg(t.title, 'Playlist: ' + pl.name, t.text, it.level || 'intermediate', 'list', { mode: 'playlist', backTo: 'playlists',
        onBeforeRewards: function (res, tt) { if (tt.correctChars >= t.text.length * 0.9) { pl.done = pl.done || {}; pl.done[it.id] = true; } } }));
    }; });
  }

  /* ================= SPECIAL CHALLENGES ================= */
  var SYMBOLS = '!@#$%^&*()-_=+[]{};:,.<>/?';
  var CHALLENGES = [
    { id: 'no-backspace', title: 'No-Backspace Sprint', rule: 'Type three sentences without pressing Backspace. Needs 95%+ accuracy.', reward: 60, icon: 'spell-check',
      make: function () { return { text: TM.Texts.sentences('medium', 3).join(' ') }; },
      ok: function (res) { return res.backspaces === 0 && res.acc >= 95; } },
    { id: 'symbol-sprint', title: 'Symbol Sprint', rule: 'Type a 60-symbol line with 90%+ accuracy.', reward: 80, icon: 'bullseye',
      make: function () { var s = ''; for (var i = 0; i < 60; i++) s += SYMBOLS.charAt(Math.floor(Math.random() * SYMBOLS.length)); return { text: s }; },
      ok: function (res) { return res.acc >= 90 && res.correctChars >= 60; } },
    { id: 'perfect-paragraph', title: 'Perfect Paragraph', rule: 'Finish a hard paragraph with 100% accuracy.', reward: 120, icon: 'paragraph',
      make: function () { return { text: TM.Texts.paragraph('hard') }; },
      ok: function (res) { return res.acc >= 100 && res.correctChars >= res.chars && res.chars > 0; } },
    { id: 'alphabet-marathon', title: 'Alphabet Marathon', rule: 'Type every letter three times with 95%+ accuracy.', reward: 70, icon: 'keyboard',
      make: function () { var l = 'abcdefghijklmnopqrstuvwxyz', all = (l + l + l).split(''); return { text: TM.shuffle(all).join(' ') }; },
      ok: function (res) { return res.acc >= 95 && res.correctChars >= 50; } },
    { id: 'speed-burst', title: 'Speed Burst', rule: 'A 30-second burst. Reach 40 WPM or more.', reward: 90, icon: 'stopwatch', timed: 30,
      make: function () { return { stream: true }; },
      ok: function (res) { return res.wpm >= 40 && res.ms >= 25000; } }
  ];
  F.CHALLENGES = CHALLENGES;
  function startChallenge(c) {
    var p = player(), made = c.make();
    var cfg = c.timed ? { mode: 'challenge', title: c.title, icon: c.icon, stream: true, timeLimit: c.timed, level: 'intermediate', difficulty: 'intermediate', photo: 'assets/img/street-pisa.jpg', backTo: 'challenges', sub: c.rule }
      : runCfg(c.title, c.rule, made.text, 'intermediate', c.icon, { mode: 'challenge', backTo: 'challenges' });
    cfg.onBeforeRewards = function (res, t, extra) {
      var passed = c.ok(res), rec = p.challenges[c.id] || (p.challenges[c.id] = { attempts: 0, best: 0, done: false, rewarded: false });
      rec.attempts += 1; rec.best = Math.max(rec.best, Math.round(res.wpm || 0));
      extra.challenge = { passed: passed, title: c.title };
      if (passed && !rec.done) { rec.done = true; res.extraCoins = c.reward; res.extraLabel = 'Challenge: ' + c.title; rec.rewarded = true; }
    };
    cfg.onResults = function (d) {
      var ch = d.extra && d.extra.challenge; if (!ch) return '';
      return '<div class="banner">' + E_(ch.passed ? '1f3c6' : '1f914') + '<span><b>' + (ch.passed ? 'Challenge passed!' : 'Not passed this time') + '</b> · ' + esc(ch.title) + '</span></div>';
    };
    TM.Run.start(cfg);
  }
  TM.register('challenges', function (root) {
    var p = player();
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('trophy') + ' Special Challenges</h2><p>Each challenge is scored from your real results. The coin reward is paid the first time you pass.</p></div>' +
      '<div class="grid g2">' + CHALLENGES.map(function (c) {
        var rec = p.challenges[c.id] || { attempts: 0, best: 0, done: false };
        return '<div class="panel"><h2>' + I(c.icon) + ' ' + esc(c.title) + '</h2><p>' + esc(c.rule) + '</p>' +
          '<p class="small muted">Reward: ' + c.reward + ' coins (first pass) · Attempts: ' + rec.attempts + ' · Best WPM: ' + rec.best + ' · ' + (rec.done ? '<b>Completed</b>' : 'Not completed yet') + '</p>' +
          '<button class="btn sm primary" data-ch="' + c.id + '">' + I('play') + ' Play</button></div>';
      }).join('') + '</div>';
    wireBack(root);
    $$('[data-ch]', root).forEach(function (b) { b.onclick = function () { startChallenge(CHALLENGES.filter(function (c) { return c.id === b.getAttribute('data-ch'); })[0]); }; });
  });

  /* ================= GHOST REPLAY ================= */
  function replayable(p) { return (p.sessions || []).filter(function (s) { return s.tl && s.tl.length; }); }
  TM.register('replay', function (root, prm) {
    var p = player(), list = replayable(p);
    if (!list.length) {
      root.innerHTML = '<div class="head">' + back() + '<h2>' + I('clock') + ' Ghost Replay</h2></div><div class="panel"><p>Play a few games first. Replays are kept for your 30 most recent runs.</p></div>';
      return wireBack(root);
    }
    function opt(s, sel) { return '<option value="' + s.id + '"' + (s.id === sel ? ' selected' : '') + '>' + esc(s.label) + ' · ' + s.wpm + ' WPM · ' + s.acc + '% · ' + fmtDate(s.at) + '</option>'; }
    var a = list.filter(function (s) { return s.id === (prm && prm.a); })[0] || list[0];
    var b = list.filter(function (s) { return s.id === (prm && prm.b); })[0] || list[1] || list[0];
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('clock') + ' Ghost Replay</h2><p>Watch two past runs race each other. Bar length = correct characters typed so far.</p></div>' +
      '<div class="panel"><div class="grid g2"><label class="f">Run A<select id="rp-a">' + list.map(function (s) { return opt(s, a.id); }).join('') + '</select></label>' +
      '<label class="f">Run B<select id="rp-b">' + list.map(function (s) { return opt(s, b.id); }).join('') + '</select></label></div>' +
      '<div class="row" style="margin-top:14px"><button class="btn primary" id="rp-play">' + I('play') + ' Play</button><button class="btn" id="rp-reset">Restart</button><button class="btn" id="rp-speed">1x</button></div>' +
      '<div id="rp-lanes" style="margin-top:16px"></div></div>';
    wireBack(root);
    $('#rp-a', root).onchange = function () { TM.go('replay', { a: this.value, b: $('#rp-b', root).value }, { back: true }); };
    $('#rp-b', root).onchange = function () { TM.go('replay', { a: $('#rp-a', root).value, b: this.value }, { back: true }); };
    F.replayPlayer(root, a, b);
  });
  F.replayPlayer = function (root, a, b) {
    var speed = 1, t = 0, raf = null, last = 0, ta = a.tl, tb = b.tl;
    var maxC = Math.max(a.correctChars, b.correctChars, 1), dur = Math.max(ta[ta.length - 1][0], tb[tb.length - 1][0], 1000);
    function at(tl, ms) { var c = 0; for (var i = 0; i < tl.length && tl[i][0] <= ms; i++) c = tl[i][1]; return c; }
    function lane(name, s, c, ms) {
      var w = Math.round(c / maxC * 100), wpm = ms > 0 ? TM.round((c / 5) / (ms / 60000), 1) : 0;
      return '<div class="lane"><div class="row" style="justify-content:space-between"><b>' + esc(name) + ' · ' + esc(s.label) + '</b><span>' + c + ' correct · ' + wpm + ' WPM</span></div>' +
        '<div class="bar" style="height:16px"><i style="width:' + w + '%"></i></div></div>';
    }
    function draw() {
      var ms = Math.min(t, dur);
      $('#rp-lanes', root).innerHTML = lane('A', a, at(ta, ms), ms) + '<div style="height:10px"></div>' + lane('B', b, at(tb, ms), ms) +
        '<p class="small muted">Time ' + TM.round(ms / 1000, 1) + ' s of ' + TM.round(dur / 1000, 1) + ' s</p>';
    }
    function step(now) {
      if (!last) last = now; t += (now - last) * speed; last = now;
      if (t >= dur) { t = dur; draw(); raf = null; $('#rp-play', root).innerHTML = I('play') + ' Play'; return; }
      draw(); raf = requestAnimationFrame(step);
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; last = 0; $('#rp-play', root).innerHTML = I('play') + ' Play'; }
    $('#rp-play', root).onclick = function () {
      if (raf) return stop();
      if (t >= dur) t = 0; last = 0; this.innerHTML = I('pause') + ' Pause'; raf = requestAnimationFrame(step);
    };
    $('#rp-reset', root).onclick = function () { stop(); t = 0; draw(); };
    $('#rp-speed', root).onclick = function () { speed = speed === 1 ? 4 : 1; this.textContent = speed + 'x'; };
    draw();
  };

  /* ================= URDU TYPING ================= */
  var URDU = [
    'یہ ایک آسان جملہ ہے جسے آپ ٹائپ کر سکتے ہیں۔',
    'روزانہ تھوڑی مشق سے رفتار اور درستگی دونوں بہتر ہوتی ہیں۔',
    'کتاب پڑھنا ایک اچھی عادت ہے۔',
    'ہم سب کو صاف ستھرے اور محفوظ ماحول میں رہنا چاہیے۔',
    'پاکستان کے شمال میں بلند و بالا پہاڑ ہیں۔',
    'ٹائپنگ کی مشق کے لیے پرسکون جگہ منتخب کریں۔'
  ];
  function startUrdu() {
    TM.Run.start(runCfg('Urdu Typing', 'Type with an English keyboard (keys produce the Urdu letters shown) or your Urdu keyboard. Hold Shift for the small top letter.', TM.shuffle(URDU).slice(0, 3).join(' '), 'beginner', 'globe', { mode: 'urdu', backTo: 'modes' }));
  }

  /* ================= SETTINGS: accessibility & language ================= */
  TM.register('settings', (function (orig) {
    return function (root, prm) {
      orig(root, prm);
      var a = F.a11y(), panel = document.createElement('div');
      panel.className = 'panel'; panel.style.marginTop = '16px';
      panel.innerHTML = '<h2>' + I('eye') + ' Accessibility & language</h2><div class="grid g2">' +
        '<label class="switch"><span>High contrast<br><small class="muted">Stronger borders and text colours</small></span><input type="checkbox" id="a-hc"' + (a.highContrast ? ' checked' : '') + '></label>' +
        '<label class="switch"><span>Wider letter spacing<br><small class="muted">Easier to read</small></span><input type="checkbox" id="a-ws"' + (a.wideSpacing ? ' checked' : '') + '></label>' +
        '<label class="switch"><span>Plain background<br><small class="muted">Turns off photos and 3D background</small></span><input type="checkbox" id="a-nb"' + (a.noBackground ? ' checked' : '') + '></label>' +
        '<label class="switch"><span>Screen size<br><small class="muted">Zoom the whole game</small></span><select id="a-sc" style="width:auto">' + [100, 115, 130, 150].map(function (v) { return '<option value="' + v + '"' + (a.uiScale === v ? ' selected' : '') + '>' + v + '%</option>'; }).join('') + '</select></label>' +
        '<label class="switch"><span>Language<br><small class="muted">Menu in Urdu (right-to-left)</small></span><select id="a-lg" style="width:auto"><option value="en"' + (a.language === 'en' ? ' selected' : '') + '>English</option><option value="ur"' + (a.language === 'ur' ? ' selected' : '') + '>اردو</option></select></label>' +
        '</div><p class="small muted">These settings are saved on this device.</p>';
      root.appendChild(panel);
      function upd() { F.saveA11y({ highContrast: $('#a-hc', root).checked, wideSpacing: $('#a-ws', root).checked, noBackground: $('#a-nb', root).checked, uiScale: Number($('#a-sc', root).value), language: $('#a-lg', root).value }); }
      ['a-hc', 'a-ws', 'a-nb', 'a-sc', 'a-lg'].forEach(function (id) { $('#' + id, root).onchange = upd; });
    };
  })(TM.screens.settings));

  /* ================= boot-time hooks ================= */
  F.applyA11y();
  TM.Feat.ready = true;

  /* Offline support: service worker caches the app shell (see sw.js). Admin and Supabase calls are never cached. */
  F.registerOffline = function () {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ }); });
  };
  F.registerOffline();
})(window.TM);
