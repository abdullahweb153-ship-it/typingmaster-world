/* Menu screens: Home, Game Modes, Learn Typing, Finger Training, Leaderboard, Achievements, Profile, Rewards (shop), Settings. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, $$ = TM.$$, I = TM.icon, E = TM.emoji, esc = TM.esc;

  TM.MODES = [
    { id: 'practice', title: 'Typing Practice', icon: 'keyboard', photo: 'assets/img/park.jpg', desc: 'Words, sentences or paragraphs at Beginner, Intermediate and Advanced level.' },
    { id: 'rain', title: 'Word Rain', icon: 'cloud-rain', photo: 'assets/img/space-milkyway.jpg', desc: 'Words fall from space. Type them before they hit the ground!' },
    { id: 'race', title: 'Typing Racing', icon: 'flag-checkered', photo: 'assets/img/road-bridge.jpg', desc: 'Your car drives as fast as you type. Beat the pace car to the finish line.' },
    { id: 'time', title: 'Time Attack', icon: 'stopwatch', photo: 'assets/img/street-pisa.jpg', desc: '30, 60 or 120 seconds. How many words can you type?' },
    { id: 'sentence', title: 'Sentence Challenge', icon: 'spell-check', photo: 'assets/img/lake-bridge.jpg', desc: 'Complete real English sentences with perfect accuracy.' },
    { id: 'paragraph', title: 'Paragraph Challenge', icon: 'paragraph', photo: 'assets/img/castle-night.jpg', desc: 'Long English paragraphs. Beat your completion time.' },
    { id: 'endless', title: 'Endless Typing', icon: 'infinity', photo: 'assets/img/moon.jpg', desc: 'Unlimited words that get harder. Build streaks for a score multiplier.' },
    { id: 'finger', title: 'Finger Training', icon: 'hand', photo: 'assets/img/park-winter.jpg', desc: 'Touch-typing lessons with animated hands and finger colours.' },
    { id: 'daily', title: 'Daily Challenge', icon: 'calendar-day', photo: 'assets/img/earth-day.jpg', desc: 'One new challenge every day. Keep your streak alive for bigger rewards.' },
    { id: 'multi', title: 'Multiplayer Race', icon: 'users', photo: 'assets/img/earth-night.jpg', desc: 'Private race rooms with real players. Join with a room code.' }
  ];
  var LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']];
  var DIFF = { beginner: 'easy', intermediate: 'medium', advanced: 'hard' };
  function enabled(id) { var m = TM.content().settings.modes[id]; return !m || m.enabled !== false; }
  function back() { return '<button class="btn sm back" data-back>' + I('arrow-left') + ' Back</button>'; }
  function wire(root) { $$('[data-back]', root).forEach(function (b) { b.onclick = function () { TM.back(); }; }); $$('[data-go]', root).forEach(function (b) { b.onclick = function () { TM.go(b.getAttribute('data-go')); }; }); }
  function seg(name, opts, val) { return '<div class="seg" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" class="' + (o[0] === val ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function segVal(root, name) { var b = $('[data-seg="' + name + '"] .on', root); return b ? b.getAttribute('data-v') : null; }
  function segWire(root) { $$('.seg', root).forEach(function (s) { $$('button', s).forEach(function (b) { b.onclick = function () { $$('button', s).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); }; }); }); }

  /* ================= HOME ================= */
  TM.register('home', function (root) {
    var p = TM.Store.player(), c = TM.content(), lv = p ? TM.Rewards.levelInfo(p.xp) : null;
    var ann = (c.announcements || []).filter(function (a) { return a.active !== false && a.text; });
    var tiles = [['modes', 'gamepad', 'Game Modes', '10 ways to play'], ['learn', 'graduation-cap', 'Learn Typing', 'English lessons step by step'], ['finger', 'hand', 'Finger Training', 'Touch typing with both hands'],
      ['leaderboard', 'ranking-star', 'Leaderboard', 'Best speeds'], ['achievements', 'award', 'Achievements', 'Badges to collect'], ['profile', 'circle-user', 'Player Profile', 'Stats & progress charts'],
      ['shop', 'gift', 'Rewards & Shop', 'Themes, keyboards, cars'], ['settings', 'gear', 'Settings', 'Sound, display, data']];
    root.innerHTML = ann.map(function (a) { return '<div class="banner">' + E(a.type === 'event' ? '1f389' : '1f514') + '<span>' + esc(a.text) + '</span></div>'; }).join('') +
      '<div class="hero"><div><h2>TYPING<br>MASTER</h2><span class="ed">ULTIMATE EDITION</span>' +
      '<p class="lead">Learn to touch type, race real players and master English – one key at a time.</p>' +
      '<div class="cta"><button class="btn primary big" id="h-play">' + I('play') + ' Play Now</button><button class="btn big" data-go="modes">' + I('gamepad') + ' Game Modes</button></div>' +
      (p ? '<div class="statline"><span class="chip">' + E('26a1') + ' Best ' + p.bestWpm + ' WPM</span><span class="chip">' + E('1f3c5') + ' Level ' + lv.level + ' / ' + TM.Rewards.levelCfg().count + '</span><span class="chip">' + E('1f3af') + ' ' + p.games + ' games</span></div>' : '') +
      '</div><div class="hero-card"><img src="assets/img/earth-night.jpg" alt="Earth at night, photo by NASA"><div class="ov"></div><div class="cap"><b>' + E('1f30d') + ' Type with the world</b><p class="small muted" style="margin:.3em 0 0">Daily challenge, multiplayer rooms and online leaderboards.</p></div></div></div>' +
      '<div class="tiles">' + tiles.map(function (t) { return '<button class="tile" data-go="' + t[0] + '"><span class="ti">' + I(t[1]) + '</span><b>' + t[2] + '</b><small>' + t[3] + '</small></button>'; }).join('') +
      '<a class="tile admin" href="admin.html"><span class="ti">' + I('user-shield') + '</span><b>Admin Login</b><small>Owners &amp; admins only</small></a></div>' +
      (p ? '<div class="grid g2" style="margin-top:18px"><div class="panel missions"><h2>' + I('bullseye') + ' Daily missions</h2><div id="h-missions"></div></div>' +
        '<div class="panel"><h2>' + I('calendar-day') + ' Daily challenge</h2><p>' + (TM.Rewards.dailyDone() ? E('2705') + ' Done today – come back tomorrow!' : 'A new challenge is waiting. Streak: <b>' + p.daily.streak + '</b> day(s).') + '</p>' +
        '<button class="btn primary" id="h-daily">' + I('play') + ' ' + (TM.Rewards.dailyDone() ? 'Practise again' : 'Start daily challenge') + '</button></div></div>' : '');
    wire(root);
    $('#h-play', root).onclick = function () { startPractice('words', p && p.bestWpm >= 35 ? 'intermediate' : 'beginner'); };
    if ($('#h-daily', root)) $('#h-daily', root).onclick = function () { TM.startMode('daily'); };
    if ($('#h-missions', root)) renderMissions($('#h-missions', root));
  });
  function renderMissions(el) {
    el.innerHTML = TM.Rewards.missions().map(function (r) {
      return '<div class="m"><span>' + esc(r.m.title) + ' <small class="muted">(' + r.value + ' / ' + r.m.goal + ')</small></span>' +
        (r.claimed ? '<span class="badge">' + I('check') + ' Claimed</span>' : r.done ? '<button class="btn sm primary" data-claim="' + r.m.id + '">Claim ' + r.m.coins + '</button>' : '<span class="badge no">' + E('1fa99') + ' ' + r.m.coins + '</span>') +
        '<div class="bar"><i style="width:' + Math.round(r.value / r.m.goal * 100) + '%"></i></div></div>';
    }).join('');
    $$('[data-claim]', el).forEach(function (b) { b.onclick = function () { var n = TM.Rewards.claimMission(b.getAttribute('data-claim')); if (n) { TM.Audio.achievement(); TM.toast(E('1fa99') + ' +' + n + ' coins', 'good'); TM.renderTop(); renderMissions(el); } }; });
  }

  /* ================= GAME MODES ================= */
  TM.register('modes', function (root) {
    var p = TM.Store.player();
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('gamepad') + ' Game Modes</h2><p>Choose how you want to play. Your best speed is shown on each card.</p></div><div class="modes">' +
      TM.MODES.map(function (m, i) {
        var best = p && p.bests[m.id];
        return '<button class="mode' + (enabled(m.id) ? '' : ' off') + '" data-mode="' + m.id + '"><img class="ph" src="' + m.photo + '" alt="" loading="lazy"><span class="ov"></span>' +
          (best ? '<span class="chip best">' + E('26a1') + best + ' WPM</span>' : '') + '<span class="in"><span class="num">MODE ' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="t">' + I(m.icon) + ' ' + m.title + '</span><span class="d">' + m.desc + (enabled(m.id) ? '' : ' <b>(disabled by admin)</b>') + '</span></span></button>';
      }).join('') + '</div>';
    wire(root);
    $$('[data-mode]', root).forEach(function (b) { b.onclick = function () { TM.startMode(b.getAttribute('data-mode')); }; });
  });

  function makePractice(kind, level) {
    var cfg = { mode: 'practice', title: 'Typing Practice', icon: 'keyboard', difficulty: level, photo: 'assets/img/park.jpg', backTo: 'modes' };
    cfg.sub = (kind === 'words' ? 'English words' : kind === 'sentences' ? 'English sentences' : 'Paragraph') + ' · ' + level.charAt(0).toUpperCase() + level.slice(1);
    if (kind === 'words') cfg.text = TM.Texts.words(level, level === 'advanced' ? 25 : 30);
    else if (kind === 'sentences') cfg.text = TM.Texts.sentences(DIFF[level], 3).join(' ');
    else cfg.text = TM.Texts.paragraph(DIFF[level]);
    cfg.fresh = function () { return makePractice(kind, level); };
    return cfg;
  }
  function startPractice(kind, level) { TM.Run.start(makePractice(kind, level)); }

  TM.startMode = function (id) {
    if (!enabled(id)) return TM.toast(I('lock') + ' This mode is disabled by the admin.', 'bad');
    var m = TM.MODES.filter(function (x) { return x.id === id; })[0], set = TM.content().settings.modes[id] || {};
    if (id === 'rain') return setupModal(m, seg('lvl', LEVELS, 'beginner'), function (b) { TM.go('rain', { level: segVal(b, 'lvl') }); });
    if (id === 'race') return TM.go('raceSetup');
    if (id === 'finger') return TM.go('finger');
    if (id === 'multi') return TM.go('multi');
    if (id === 'practice') return setupModal(m, '<label class="f">What to type</label>' + seg('kind', [['words', 'Words'], ['sentences', 'Sentences'], ['paragraph', 'Paragraph']], 'words') +
      '<label class="f" style="margin-top:12px">Level</label>' + seg('lvl', LEVELS, 'beginner'), function (b) { startPractice(segVal(b, 'kind'), segVal(b, 'lvl')); });
    if (id === 'time') return setupModal(m, '<label class="f">Duration</label>' + seg('dur', (set.durations || [30, 60, 120]).map(function (d) { return [String(d), d + ' seconds']; }), '60') +
      '<label class="f" style="margin-top:12px">Words</label>' + seg('lvl', LEVELS, 'beginner'), function (b) {
        var d = Number(segVal(b, 'dur')), lvl = segVal(b, 'lvl');
        TM.Run.start({ mode: 'time', title: 'Time Attack · ' + d + 's', icon: 'stopwatch', stream: true, timeLimit: d, level: lvl, difficulty: lvl, photo: m.photo, backTo: 'modes' });
      });
    if (id === 'sentence') return setupModal(m, '<label class="f">Difficulty</label>' + seg('d', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'easy'), function (b) {
      var d = segVal(b, 'd'), n = set.count || 5, make = function () { return { mode: 'sentence', title: 'Sentence Challenge', icon: 'spell-check', parts: TM.Texts.sentences(d, n), partLabel: 'Sentence', difficulty: { easy: 'beginner', medium: 'intermediate', hard: 'advanced' }[d], photo: m.photo, backTo: 'modes', fresh: make, sub: n + ' sentences · ' + d }; };
      TM.Run.start(make());
    });
    if (id === 'paragraph') return setupModal(m, '<label class="f">Difficulty</label>' + seg('d', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], 'medium'), function (b) {
      var d = segVal(b, 'd'), make = function () { return { mode: 'paragraph', title: 'Paragraph Challenge', icon: 'paragraph', text: TM.Texts.paragraph(d), difficulty: { easy: 'beginner', medium: 'intermediate', hard: 'advanced' }[d], photo: m.photo, backTo: 'modes', fresh: make, sub: d + ' paragraph · your completion time is recorded' }; };
      TM.Run.start(make());
    });
    if (id === 'endless') return TM.Run.start({ mode: 'endless', title: 'Endless Typing', icon: 'infinity', stream: true, photo: m.photo, backTo: 'modes', difficulty: 'intermediate',
      sub: 'Correct words in a row raise your multiplier (up to x10). Words get harder as you score. Your record: ' + TM.Store.player().records.endless });
    if (id === 'daily') {
      var dly = TM.Daily.today(), done = TM.Rewards.dailyDone();
      return TM.Run.start({ mode: 'daily', title: 'Daily Challenge · ' + TM.today(), icon: 'calendar-day', text: dly.text, photo: m.photo, backTo: 'home', difficulty: 'intermediate',
        sub: done ? 'Already completed today – practise for fun (no extra daily reward).' : 'Finish it once today for the daily reward. Streak: ' + TM.Store.player().daily.streak,
        onBeforeRewards: function (res, t, extra) { if (!done && t.chars >= dly.text.length * 0.9) extra.daily = TM.Rewards.completeDaily(Math.round(res.wpm)); },
        onResults: function (d) { return d.extra.daily ? '<div class="banner">' + E('1f381') + '<span><b>Daily reward: +' + d.extra.daily.coins + ' coins, +' + d.extra.daily.xp + ' XP</b> · streak ' + d.extra.daily.streak + ' day(s)</span></div>' : ''; } });
    }
  };
  function setupModal(m, body, go) {
    var b = TM.modal('<h2>' + I(m.icon) + ' ' + m.title + '</h2><p class="muted">' + m.desc + '</p><div class="grid" style="gap:8px">' + body + '</div>' +
      '<div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="su-go">' + I('play') + ' Start</button></div>');
    segWire(b); b.querySelector('#su-go').onclick = function () { var box = b; TM.closeModal(); go(box); };
  }

  /* ================= LEARN TYPING (English) ================= */
  function learnState(p, u) { return p.learn[u.id] || { lessons: {}, passed: false }; }
  function unitUnlocked(p, units, i) { return i === 0 || learnState(p, units[i - 1]).passed; }
  TM.register('learn', function (root) {
    var p = TM.Store.player(), units = TM.content().learn;
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('graduation-cap') + ' Learn Typing – English</h2><p>Pass each unit to unlock the next. Every lesson has an accuracy and speed target.</p></div>' +
      '<div class="grid g2">' + units.map(function (u, i) {
        var s = learnState(p, u), n = Object.keys(s.lessons).filter(function (k) { return s.lessons[k].passed; }).length, open = unitUnlocked(p, units, i);
        return '<button class="lesson' + (open ? '' : ' locked') + '" data-unit="' + i + '">' + E(u.icon || '1f4da') + '<span class="sp"><b>' + (i + 1) + '. ' + esc(u.title) + '</b><br><small class="muted">' + u.lessons.length + ' lessons · target ' + u.target.acc + '% & ' + u.target.wpm + ' WPM</small></span>' +
          (s.passed ? '<span class="badge">' + I('check') + ' Passed</span>' : open ? '<span class="badge no">' + n + ' / ' + u.lessons.length + '</span>' : '<span class="badge no">' + I('lock') + '</span>') + '</button>';
      }).join('') + '</div><p class="small muted" style="margin-top:14px">' + I('image') + ' Background photo: City park (Humus, CC BY 3.0).</p>';
    wire(root);
    $$('[data-unit]', root).forEach(function (b) { b.onclick = function () { var i = Number(b.getAttribute('data-unit')); if (!unitUnlocked(p, units, i)) return TM.toast(I('lock') + ' Pass the previous unit first.', 'bad'); TM.go('unit', { i: i }); }; });
    return { photo: 'assets/img/park.jpg' };
  });
  function lessonText(u, l) {
    var c = TM.content();
    if (l.text) return l.text;
    if (u.vocab) { var v = c.vocabulary.slice(l.range[0], l.range[1]); return v.map(function (x) { return x.word; }).join(' ') + ' ' + v.slice(0, 2).map(function (x) { return x.example; }).join(' '); }
    if (l.src) { var arr = c[l.src[0]][l.src[1]] || []; return arr.slice(l.src[2], l.src[3]).join(' '); }
    return 'type this';
  }
  TM.register('unit', function (root, prm) {
    var p = TM.Store.player(), units = TM.content().learn, u = units[prm.i], s = learnState(p, u);
    root.innerHTML = '<div class="head">' + back() + '<h2>' + E(u.icon || '1f4da') + ' ' + esc(u.title) + '</h2><p>Pass every lesson with at least <b>' + u.target.acc + '% accuracy</b> and <b>' + u.target.wpm + ' WPM</b>.</p></div><div class="grid">' +
      u.lessons.map(function (l, j) { var r = s.lessons[j]; return '<button class="lesson" data-l="' + j + '">' + I('book-open') + '<span class="sp"><b>Lesson ' + (j + 1) + ': ' + esc(l.title) + '</b><br><small class="muted">' + esc(lessonText(u, l).slice(0, 80)) + '…</small></span>' +
        (r ? '<span class="badge' + (r.passed ? '' : ' no') + '">' + (r.passed ? I('check') + ' ' : '') + r.wpm + ' WPM · ' + r.acc + '%</span>' : '<span class="badge no">New</span>') + '</button>'; }).join('') + '</div>';
    wire(root);
    $$('[data-l]', root).forEach(function (b) { b.onclick = function () { runLesson(prm.i, Number(b.getAttribute('data-l'))); }; });
    return { photo: 'assets/img/park.jpg' };
  });
  function runLesson(ui, li) {
    var units = TM.content().learn, u = units[ui], l = u.lessons[li];
    TM.Run.start({ mode: 'learn', title: u.title + ' · ' + l.title, icon: 'graduation-cap', text: lessonText(u, l), vocab: !!u.vocab, photo: 'assets/img/park.jpg', backTo: 'learn', showKeyboard: true, difficulty: 'beginner',
      sub: 'Target: ' + u.target.acc + '% accuracy and ' + u.target.wpm + ' WPM',
      onBeforeRewards: function (res, t, extra) {
        var p = TM.Store.player(), s = p.learn[u.id] || (p.learn[u.id] = { lessons: {}, passed: false }), pass = t.acc >= u.target.acc && t.wpm >= u.target.wpm;
        var prev = s.lessons[li]; s.lessons[li] = { acc: TM.round(t.acc, 1), wpm: Math.round(t.wpm), passed: pass || !!(prev && prev.passed) };
        var all = u.lessons.every(function (_, j) { return s.lessons[j] && s.lessons[j].passed; }); if (all && !s.passed) { s.passed = true; extra.unitPassed = true; res.extraCoins = 50; res.extraLabel = 'Unit passed'; }
        extra.pass = pass; TM.Store.save();
      },
      onResults: function (d) { var u2 = u.target; return d.extra.pass ? '<div class="banner">' + E('2705') + '<b>Lesson passed!' + (d.extra.unitPassed ? ' Unit complete – the next unit is unlocked.' : '') + '</b></div>' : '<div class="banner">' + E('1f4aa') + '<span>Not passed yet – you need ' + u2.acc + '% accuracy and ' + u2.wpm + ' WPM. Try again slowly and carefully.</span></div>'; },
      next: li < u.lessons.length - 1 ? function () { runLesson(ui, li + 1); } : null });
  }

  /* ================= FINGER TRAINING ================= */
  TM.register('finger', function (root) {
    var p = TM.Store.player(), ls = TM.content().fingerLessons, groups = {};
    ls.forEach(function (l) { (groups[l.group] = groups[l.group] || []).push(l); });
    var fs = p.fingerStats;
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('hand') + ' Finger Training</h2><p>Proper touch typing: each finger owns its own keys. Follow the glowing key and the glowing finger.</p></div>' +
      '<div class="notice">' + I('circle-info') + ' <b>Honest note:</b> a normal keyboard cannot tell which finger pressed a key. The game shows which finger <i>should</i> press each key, warns when you hit a key that belongs to a different finger, and asks you to rate your own finger use after each lesson.</div>' +
      '<div class="grid g2" style="margin-top:16px"><div>' + Object.keys(groups).map(function (g) {
        return '<h2 style="margin-top:6px">' + I(g === 'Rows' ? 'layer-group' : g === 'Hands' ? 'hands' : 'fingerprint') + ' ' + g + '</h2><div class="grid" style="gap:8px;margin-bottom:14px">' + groups[g].map(function (l) {
          var r = p.finger[l.id]; return '<button class="lesson" data-fl="' + l.id + '">' + I('keyboard') + '<span class="sp"><b>' + esc(l.title) + '</b><br><small class="muted">Keys: ' + esc(l.keys === ' ' ? 'Space' : l.keys) + '</small></span>' +
            (r ? '<span class="badge' + (r.done ? '' : ' no') + '">' + (r.done ? I('check') + ' ' : '') + r.acc + '%</span>' : '<span class="badge no">New</span>') + '</button>';
        }).join('') + '</div>';
      }).join('') + '</div><div><div class="panel fbars"><h2>' + I('chart-column') + ' Finger performance</h2>' +
      Object.keys(TM.FINGERS).map(function (f) { var s = fs[f] || { ok: 0, err: 0 }, t = s.ok + s.err; return '<div class="fb"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:' + TM.FINGER_COLORS[f] + '"></i> ' + TM.FINGERS[f] + '</span><div class="bar"><i style="width:' + (t ? s.ok / t * 100 : 0) + '%"></i></div><b>' + (t ? Math.round(s.ok / t * 100) + '%' : '–') + '</b></div>'; }).join('') +
      '<p class="small muted">Accuracy of the keys each finger is responsible for, across all games.</p></div><div class="panel" style="margin-top:16px"><h2>' + I('keyboard') + ' Finger chart</h2><div id="fk"></div></div></div></div>';
    wire(root); new TM.Keyboard($('#fk', root), { legend: true });
    $$('[data-fl]', root).forEach(function (b) { b.onclick = function () { runFinger(b.getAttribute('data-fl')); }; });
    return { photo: 'assets/img/park-winter.jpg' };
  });
  function runFinger(id) {
    var ls = TM.content().fingerLessons, idx = ls.findIndex(function (x) { return x.id === id; }), l = ls[idx];
    TM.Run.start({ mode: 'finger', title: 'Finger Training · ' + l.title, icon: 'hand', text: l.text, fingerMode: true, photo: 'assets/img/park-winter.jpg', backTo: 'finger', difficulty: 'beginner',
      sub: 'Keys: ' + (l.keys === ' ' ? 'Space bar' : l.keys) + ' · look at the screen, not your hands',
      onBeforeRewards: function (res, t) { var p = TM.Store.player(), prev = p.finger[l.id] || {}; p.finger[l.id] = { acc: Math.max(prev.acc || 0, Math.round(t.acc)), wpm: Math.max(prev.wpm || 0, Math.round(t.wpm)), done: !!prev.done || t.acc >= 85 }; TM.Store.save(); },
      afterResults: function (root2) {
        var box = document.createElement('div'); box.className = 'panel'; box.style.marginTop = '16px';
        box.innerHTML = '<h2>' + I('hand') + ' Self-check: did you use the correct fingers?</h2><div class="row"><button class="btn" data-sa="yes">' + E('1f44d') + ' Yes, nearly always</button><button class="btn" data-sa="some">' + E('1f914') + ' Sometimes</button><button class="btn" data-sa="no">' + E('1f64b') + ' Not yet</button></div><p class="small muted" id="sa-msg"></p>';
        root2.appendChild(box);
        $$('[data-sa]', box).forEach(function (b) { b.onclick = function () { var p = TM.Store.player(); p.selfAssess.unshift({ lesson: l.id, answer: b.getAttribute('data-sa'), at: Date.now() }); p.selfAssess = p.selfAssess.slice(0, 50); TM.Store.save(); $$('[data-sa]', box).forEach(function (x) { x.disabled = true; });
          $('#sa-msg', box).textContent = b.getAttribute('data-sa') === 'yes' ? 'Great! Keep looking at the screen, not the keyboard.' : 'Tip: slow down and say the finger name in your head before each key. Speed comes later.'; }; });
      },
      next: idx < ls.length - 1 ? function () { runFinger(ls[idx + 1].id); } : null });
  }

  /* ================= LEADERBOARD ================= */
  TM.register('leaderboard', function (root) {
    var tab = 'local', mode = 'all';
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('ranking-star') + ' Leaderboard</h2><p>Local = players on this device. Online = everyone (needs the online setup).</p></div>' +
      '<div class="row" style="margin-bottom:14px">' + seg('tab', [['local', 'This device'], ['online', 'Online']], 'local') + '<select id="lb-mode" style="width:auto"><option value="all">All modes</option>' +
      TM.MODES.map(function (m) { return '<option value="' + m.id + '">' + m.title + '</option>'; }).join('') + '</select></div><div class="panel" id="lb"></div>';
    wire(root); segWire(root);
    $$('[data-seg="tab"] button', root).forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-v'); draw(); }); });
    $('#lb-mode', root).onchange = function () { mode = this.value; draw(); };
    function draw() {
      var el = $('#lb', root);
      if (tab === 'online') {
        if (!TM.Online.configured()) { el.innerHTML = '<p>' + I('wifi') + ' Online leaderboard is not set up yet.</p><p class="muted small">The owner can enable it with a free Supabase project (see README → Online mode). Nothing here is simulated.</p>'; return; }
        el.innerHTML = '<p class="muted">Loading…</p>';
        TM.Online.leaderboard(mode).then(function (rows) { el.innerHTML = table(rows.map(function (r) { return { name: r.username, wpm: r.best_wpm, acc: r.acc, games: r.games }; })); }).catch(function (e) { el.innerHTML = '<p>' + esc(e.message) + '</p>'; });
        return;
      }
      var rows = TM.Store.allPlayers().map(function (x) { var d = x.data, n = d.games || 1; return { me: x.id === TM.Store.activeId(), name: d.name, wpm: mode === 'all' ? d.bestWpm : (d.bests[mode] || 0), acc: d.games ? TM.round(d.accSum / n, 1) : 0, games: d.games }; })
        .filter(function (r) { return r.wpm > 0; }).sort(function (a, b) { return b.wpm - a.wpm; });
      el.innerHTML = rows.length ? table(rows) : '<p class="muted">No scores yet for this mode. Play a game to appear here!</p>';
    }
    function table(rows) { return '<table class="t"><tr><th>#</th><th>Player</th><th>Best WPM</th><th>Avg accuracy</th><th>Games</th></tr>' + rows.map(function (r, i) { return '<tr class="' + (r.me ? 'me' : '') + '"><td>' + (i < 3 ? E(['1f947', '1f948', '1f949'][i]) : i + 1) + '</td><td>' + esc(r.name) + '</td><td><b>' + r.wpm + '</b></td><td>' + r.acc + '%</td><td>' + r.games + '</td></tr>'; }).join('') + '</table>'; }
    draw();
  });

  /* ================= ACHIEVEMENTS ================= */
  TM.register('achievements', function (root) {
    var p = TM.Store.player(), all = TM.content().achievements, got = all.filter(function (a) { return p.achievements[a.id]; }).length;
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('award') + ' Achievements</h2><p>' + got + ' of ' + all.length + ' unlocked. Each badge gives bonus coins.</p></div><div class="grid g3">' +
      all.map(function (a) { var at = p.achievements[a.id]; return '<div class="ach' + (at ? '' : ' locked') + '">' + E(a.icon || '1f3c6') + '<div><b>' + esc(a.title) + '</b><br><small class="muted">' + esc(a.desc) + '</small><br><small>' + (at ? I('check') + ' ' + new Date(at).toLocaleDateString() : E('1fa99') + ' ' + (a.coins || 0) + ' coins') + '</small></div></div>'; }).join('') + '</div>';
    wire(root);
  });

  /* ================= PROFILE / DASHBOARD ================= */
  TM.register('profile', function (root) {
    var p = TM.Store.player(), lv = TM.Rewards.levelInfo(p.xp), avg = p.games ? Math.round(p.wpmSum / p.games) : 0, acc = p.games ? TM.round(p.accSum / p.games, 1) : 0, profs = TM.Store.profiles();
    var achN = Object.keys(p.achievements).length;
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('circle-user') + ' Player Profile</h2></div>' +
      '<div class="panel"><div class="row" style="gap:20px">' + TM.avatarHtml(p, true) + '<div style="flex:1;min-width:220px"><h2 style="font-size:24px">' + esc(p.name) + '</h2>' +
      '<div class="row"><span class="chip">' + E('1f3c5') + ' Level ' + lv.level + '</span><span class="chip">' + E('2b50') + ' ' + p.xp + ' XP</span><span class="chip">' + E('1fa99') + ' ' + p.coins + ' coins</span><span class="chip" title="Days in a row you opened the game">' + E('1f4c5') + ' Login streak ' + (p.login.streak || 0) + '</span><span class="chip" title="Consecutive daily challenges completed">' + E('1f525') + ' Daily challenge streak ' + p.daily.streak + '</span></div>' +
      '<div class="bar" style="margin-top:10px;height:10px"><i style="width:' + lv.pct + '%"></i></div><small class="muted">' + (lv.max ? 'Maximum level reached!' : lv.into + ' / ' + lv.need + ' XP to level ' + (lv.level + 1)) + '</small></div>' +
      '<div class="grid" style="gap:8px"><label class="btn sm">' + I('camera') + ' Change picture<input type="file" id="pf-pic" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label><button class="btn sm" id="pf-name">' + I('pen') + ' Rename</button>' +
      (p.avatar ? '<button class="btn sm" id="pf-rmpic">' + I('trash') + ' Remove picture</button>' : '') + '</div></div></div>' +
      '<div class="hud" style="margin-top:16px">' + st('Total games', p.games) + st('Average WPM', avg) + st('Best WPM', p.bestWpm) + st('Accuracy', acc + '%') + st('Typing time', TM.fmtLong(p.typingMs)) + st('Achievements', achN + ' / ' + TM.content().achievements.length) + '</div>' +
      '<div class="grid g2"><div class="panel"><h2>' + I('chart-line') + ' Speed & accuracy (last 20 games)</h2><canvas class="chart" id="pf-chart"></canvas></div>' +
      '<div class="panel"><h2>' + I('chart-column') + ' Best WPM by mode</h2><canvas class="chart" id="pf-bars"></canvas></div></div>' +
      '<div class="panel" style="margin-top:16px"><h2>' + I('clock') + ' Recent games</h2>' + (p.history.length ? '<div style="overflow:auto"><table class="t"><tr><th>When</th><th>Mode</th><th>WPM</th><th>Accuracy</th><th>Chars</th><th>Time</th><th>Reward</th></tr>' +
        p.history.slice(0, 12).map(function (h) { return '<tr><td>' + new Date(h.at).toLocaleString() + '</td><td>' + esc(h.label) + '</td><td><b>' + h.wpm + '</b></td><td>' + h.acc + '%</td><td>' + h.chars + '</td><td>' + TM.fmtTime(h.ms) + '</td><td>+' + h.xp + ' XP · +' + h.coins + '</td></tr>'; }).join('') + '</table></div>' : '<p class="muted">No games yet.</p>') + '</div>' +
      '<div class="grid g2" style="margin-top:16px"><div class="panel"><h2>' + I('users') + ' Players on this device</h2>' + profs.list.map(function (x) { return '<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>' + esc(x.name) + (x.id === profs.activeId ? ' <span class="badge">Playing</span>' : '') + '</span><span class="row">' +
        (x.id !== profs.activeId ? '<button class="btn sm" data-sw="' + x.id + '">Switch</button><button class="btn sm danger" data-del="' + x.id + '">' + I('trash') + '</button>' : '') + '</span></div>'; }).join('') +
      '<button class="btn sm" id="pf-new" style="margin-top:10px">' + I('user-plus') + ' New player</button></div>' +
      '<div class="panel"><h2>' + I('database') + ' Backup</h2><p class="small muted">Your data is stored in this browser on this device. Export a backup file to keep it safe or move it to another computer.</p><div class="row"><button class="btn sm" id="pf-exp">' + I('file-export') + ' Export backup</button><label class="btn sm">' + I('file-import') + ' Import backup<input type="file" id="pf-imp" accept=".json,application/json" hidden></label></div>' +
      (TM.Online.configured() ? '<h2 style="margin-top:16px">' + I('globe') + ' Online account</h2><div id="pf-online"></div>' : '') + '</div></div>';
    function st(l, v) { return '<div class="stat"><small>' + l + '</small><b>' + v + '</b></div>'; }
    wire(root); drawCharts(root, p);
    $('#pf-pic', root).onchange = function () { var f = this.files[0]; if (!f) return; if (f.size > 8e6) return TM.toast('Picture is too big (max 8 MB).', 'bad'); TM.resizeImage(f, 160).then(function (url) { p.avatar = url; TM.Store.save(); TM.go('profile', null, { back: true }); }).catch(function (e) { TM.toast(esc(e.message), 'bad'); }); };
    if ($('#pf-rmpic', root)) $('#pf-rmpic', root).onclick = function () { p.avatar = null; TM.Store.save(); TM.go('profile', null, { back: true }); };
    $('#pf-name', root).onclick = function () {
      var b = TM.modal('<h2>' + I('pen') + ' Rename</h2><input type="text" id="rn" maxlength="20" value="' + esc(p.name) + '" autofocus><p id="rn-e" class="small" style="color:var(--bad)"></p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancel</button><button class="btn primary" id="rn-ok">Save</button></div>');
      b.querySelector('#rn-ok').onclick = function () { var n = TM.valid.text(b.querySelector('#rn').value, 1, 20); if (!n) { b.querySelector('#rn-e').textContent = 'Use 1–20 characters.'; return; } p.name = n; TM.Store.save(); var pr = TM.Store.profiles(); pr.list.forEach(function (x) { if (x.id === pr.activeId) x.name = n; }); TM.Store.saveProfiles(pr); TM.closeModal(); TM.go('profile', null, { back: true }); };
    };
    $$('[data-sw]', root).forEach(function (b) { b.onclick = function () { TM.Store.switchTo(b.getAttribute('data-sw')); TM.applyTheme(); TM.go('profile', null, { back: true }); }; });
    $$('[data-del]', root).forEach(function (b) { b.onclick = function () { TM.confirm('Delete this player and all their progress? This cannot be undone.', function () { TM.Store.deleteProfile(b.getAttribute('data-del')); TM.go('profile', null, { back: true }); }); }; });
    $('#pf-new', root).onclick = function () { TM.askName(function () { TM.Rewards.dailyLogin(); TM.go('profile', null, { back: true }); }, true); };
    $('#pf-exp', root).onclick = function () { TM.download('typing-master-backup-' + TM.today() + '.json', JSON.stringify(TM.Store.exportAll(), null, 1)); TM.toast(I('check') + ' Backup downloaded.', 'good'); };
    $('#pf-imp', root).onchange = function () { var f = this.files[0]; if (!f) return; TM.readFile(f).then(function (txt) { TM.Store.importAll(JSON.parse(txt)); TM.applyTheme(); TM.toast(I('check') + ' Backup imported.', 'good'); TM.go('profile', null, { back: true }); }).catch(function (e) { TM.toast(esc(e.message || 'Import failed'), 'bad'); }); };
    if ($('#pf-online', root)) onlineBox($('#pf-online', root));
  });
  function drawCharts(root, p) {
    var h = p.history.slice(0, 20).reverse(), c = $('#pf-chart', root), b = $('#pf-bars', root), css = getComputedStyle(document.documentElement);
    var acc = css.getPropertyValue('--accent').trim() || '#3fd2ff', acc2 = css.getPropertyValue('--accent2').trim() || '#8b5cf6', txt = 'rgba(232,236,255,.6)';
    function setup(cv) { var r = cv.getBoundingClientRect(), x = cv.getContext('2d'); cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; x.scale(devicePixelRatio, devicePixelRatio); return { x: x, w: r.width, h: r.height }; }
    var A = setup(c), x = A.x, W = A.w, H = A.h, pad = 34;
    x.font = '12px Inter'; x.fillStyle = txt;
    if (!h.length) { x.fillText('Play some games to see your progress chart.', pad, H / 2); }
    else {
      var maxW = Math.max(20, Math.max.apply(null, h.map(function (r) { return r.wpm; })) * 1.15);
      x.strokeStyle = 'rgba(255,255,255,.08)'; for (var g = 0; g <= 4; g++) { var gy = pad / 2 + (H - pad) * g / 4; x.beginPath(); x.moveTo(pad, gy); x.lineTo(W - 8, gy); x.stroke(); x.fillText(Math.round(maxW * (1 - g / 4)), 4, gy + 4); }
      function line(vals, max, col) { x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); vals.forEach(function (v, i) { var px = pad + (W - pad - 12) * (vals.length > 1 ? i / (vals.length - 1) : 0.5), py = pad / 2 + (H - pad) * (1 - v / max); if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); x.fillStyle = col; vals.forEach(function (v, i) { var px = pad + (W - pad - 12) * (vals.length > 1 ? i / (vals.length - 1) : 0.5), py = pad / 2 + (H - pad) * (1 - v / max); x.beginPath(); x.arc(px, py, 3.5, 0, 7); x.fill(); }); }
      line(h.map(function (r) { return r.acc; }), 100, acc2); line(h.map(function (r) { return r.wpm; }), maxW, acc);
      x.fillStyle = acc; x.fillText('● WPM', W - 140, 14); x.fillStyle = acc2; x.fillText('● Accuracy %', W - 86, 14);
    }
    var B = setup(b), y = B.x, modes = TM.MODES.filter(function (m) { return p.bests[m.id]; });
    y.font = '12px Inter'; y.fillStyle = txt;
    if (!modes.length) y.fillText('Your best speeds per mode will appear here.', 20, B.h / 2);
    else { var mx = Math.max.apply(null, modes.map(function (m) { return p.bests[m.id]; })) * 1.15, bw = (B.w - 20) / modes.length;
      modes.forEach(function (m, i) { var v = p.bests[m.id], bh = (B.h - 40) * v / mx, bx = 10 + i * bw + 6; var gr = y.createLinearGradient(0, B.h - 24 - bh, 0, B.h - 24); gr.addColorStop(0, acc); gr.addColorStop(1, acc2); y.fillStyle = gr; y.fillRect(bx, B.h - 24 - bh, bw - 12, bh);
        y.fillStyle = '#fff'; y.fillText(v, bx + 4, B.h - 28 - bh); y.fillStyle = txt; y.fillText(m.title.split(' ')[0], bx, B.h - 8); }); }
  }
  function onlineBox(el) {
    var u = TM.Online.user();
    if (u) { el.innerHTML = '<p class="small">Signed in as <b>' + esc(u.email) + '</b></p><button class="btn sm" id="on-out">' + I('right-from-bracket') + ' Sign out</button>'; $('#on-out', el).onclick = function () { TM.Online.signOut().then(function () { onlineBox(el); }); }; return; }
    el.innerHTML = '<form id="on-f" class="grid" style="gap:8px"><input type="email" id="on-e" placeholder="E-mail" required><input type="password" id="on-p" placeholder="Password (min 6)" minlength="6" required>' +
      '<div class="row"><button class="btn sm primary">' + I('right-to-bracket') + ' Sign in</button><button type="button" class="btn sm" id="on-up">' + I('user-plus') + ' Create account</button></div>' +
      '<div class="row"><button type="button" class="btn sm" id="on-g">Continue with Google</button></div><p class="small" id="on-msg"></p></form>';
    var msg = $('#on-msg', el);
    $('#on-g', el).onclick = function () { TM.Online.signInGoogle().catch(function (er) { msg.textContent = er.message; }); };
    $('#on-f', el).onsubmit = function (e) { e.preventDefault(); TM.Online.signIn($('#on-e', el).value, $('#on-p', el).value).then(function () { onlineBox(el); TM.toast(I('check') + ' Signed in', 'good'); }).catch(function (er) { msg.textContent = er.message; }); };
    $('#on-up', el).onclick = function () { TM.Online.signUp($('#on-e', el).value, $('#on-p', el).value, TM.Store.player().name).then(function (r) { if (r.needsConfirm) msg.textContent = 'Check your e-mail to confirm the account, then sign in.'; else onlineBox(el); }).catch(function (er) { msg.textContent = er.message; }); };
  }
  TM.onlineBox = onlineBox;

  /* ================= REWARDS & SHOP ================= */
  TM.register('shop', function (root) {
    var tab = 'themes';
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('gift') + ' Rewards & Shop</h2><p>Spend coins on themes, keyboard designs and car skins. Some items need a minimum level.</p></div>' +
      '<div class="grid g2" style="margin-bottom:16px"><div class="panel missions"><h2>' + I('bullseye') + ' Daily missions</h2><div id="sh-m"></div></div><div class="panel"><h2>' + I('gift') + ' Daily login rewards</h2><div class="row">' +
      TM.content().settings.rewards.dailyLogin.map(function (c, i) { var p = TM.Store.player(), on = i < (p.login.streak || 0); return '<span class="chip" style="' + (on ? 'border-color:var(--good)' : '') + '">Day ' + (i + 1) + ': ' + c + '</span>'; }).join('') +
      '</div><p class="small muted">Log in on following days to grow your streak. Missing a day restarts it.</p></div></div>' +
      seg('tab', [['themes', 'Themes'], ['keyboards', 'Keyboards'], ['cars', 'Car skins']], 'themes') + '<div class="grid g4 shop" id="sh" style="margin-top:14px"></div>';
    wire(root); segWire(root); renderMissions($('#sh-m', root));
    $$('[data-seg="tab"] button', root).forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-v'); draw(); }); });
    function draw() {
      var p = TM.Store.player(), lvl = TM.Rewards.levelInfo(p.xp).level, key = { themes: 'theme', keyboards: 'keyboard', cars: 'car' }[tab];
      $('#sh', root).innerHTML = TM.Rewards.catalog(tab).map(function (it) {
        var own = TM.Rewards.owns(tab, it.id), eq = p.equip[key] === it.id, prev = '';
        if (tab === 'themes') prev = '<div class="swatch">' + ['bg', 'panel', 'accent', 'accent2', 'text'].map(function (k) { return '<i style="background:' + it.colors[k] + '"></i>'; }).join('') + '</div>';
        if (tab === 'keyboards') prev = '<div class="kb-' + it.id + '"><div class="kbprev">' + 'QWERTY'.split('').map(function (c, i) { return '<span class="key" style="height:auto;--fc:' + ['#f472b6', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa', '#34d399'][i] + '">' + c + '</span>'; }).join('') + '</div></div>';
        if (tab === 'cars') prev = '<div class="carimg">' + E(it.emoji, '', it.name) + '</div>';
        return '<div class="item' + (eq ? ' eq' : '') + '">' + prev + '<b>' + esc(it.name) + '</b><small class="muted">' + (it.price ? E('1fa99') + ' ' + it.price : 'Free') + ' · level ' + (it.level || 1) + '</small>' +
          (eq ? '<span class="badge">' + I('check') + ' Equipped</span>' : own ? '<button class="btn sm" data-eq="' + it.id + '">Use</button>' : '<button class="btn sm primary" data-buy="' + it.id + '"' + (lvl < (it.level || 1) ? ' disabled' : '') + '>' + (lvl < (it.level || 1) ? I('lock') + ' Level ' + it.level : 'Buy') + '</button>') + '</div>';
      }).join('');
      $$('[data-buy]', root).forEach(function (b) { b.onclick = function () { try { TM.Rewards.buy(tab, b.getAttribute('data-buy')); TM.Rewards.equip(tab, b.getAttribute('data-buy')); TM.Audio.achievement(); TM.toast(I('check') + ' Unlocked!', 'good'); TM.applyTheme(); TM.renderTop(); draw(); } catch (e) { TM.toast(esc(e.message), 'bad'); } }; });
      $$('[data-eq]', root).forEach(function (b) { b.onclick = function () { TM.Rewards.equip(tab, b.getAttribute('data-eq')); TM.applyTheme(); draw(); }; });
    }
    draw();
  });

  /* ================= SETTINGS ================= */
  TM.register('settings', function (root) {
    var s = TM.settings();
    function sw(k, label, sub) { return '<label class="switch"><span>' + label + (sub ? '<br><small class="muted">' + sub + '</small>' : '') + '</span><input type="checkbox" data-k="' + k + '"' + (s[k] ? ' checked' : '') + '></label>'; }
    function rg(k, label, min, max, step) { return '<label class="switch"><span>' + label + '</span><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + s[k] + '"></label>'; }
    root.innerHTML = '<div class="head">' + back() + '<h2>' + I('gear') + ' Settings</h2></div><div class="grid g2">' +
      '<div class="panel"><h2>' + I('volume-high') + ' Sound & music</h2>' + sw('muted', 'Mute everything') + rg('sfx', 'Sound effects volume', 0, 1, 0.05) + rg('music', 'Music volume', 0, 1, 0.05) + sw('musicOn', 'Background music') +
      '<label class="switch"><span>Key sound</span><select data-k="keySound" style="width:auto">' + [['click', 'Click'], ['typewriter', 'Typewriter'], ['soft', 'Soft'], ['off', 'Off']].map(function (o) { return '<option value="' + o[0] + '"' + (s.keySound === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="panel"><h2>' + I('keyboard') + ' Typing</h2>' + sw('showKeyboard', 'Show on-screen keyboard', 'Also works as a virtual keyboard on touch screens') + sw('showHands', 'Show animated hands') +
      sw('strict', 'Strict mode', 'Wrong keys are not accepted – you must press the right one') + rg('fontSize', 'Text size', 18, 44, 1) +
      '<label class="switch"><span>Caret</span><select data-k="caret" style="width:auto"><option value="line"' + (s.caret === 'line' ? ' selected' : '') + '>Line</option><option value="block"' + (s.caret === 'block' ? ' selected' : '') + '>Block</option></select></label>' + sw('reduceMotion', 'Reduce motion', 'Turns off 3D background, particles and animations') + '</div>' +
      '<div class="panel"><h2>' + I('database') + ' Data</h2><p class="small muted">All progress is stored in <b>this browser on this device</b> (LocalStorage). Clearing browser data deletes it. For accounts across devices, the owner can enable the online mode (Supabase).</p>' +
      '<div class="row"><button class="btn sm" id="st-exp">' + I('file-export') + ' Export backup</button><label class="btn sm">' + I('file-import') + ' Import backup<input type="file" id="st-imp" accept=".json" hidden></label><button class="btn sm danger" id="st-reset">' + I('broom') + ' Reset this player</button></div></div>' +
      '<div class="panel"><h2>' + I('circle-info') + ' About & credits</h2><p class="credits">Typing Master – Ultimate Edition. Icons: Font Awesome Free (CC BY 4.0) and Twemoji (CC BY 4.0). Photos: NASA (Earth, Moon – public domain), Humus / Emil Persson (bridge, park, castle, street – CC BY 3.0) and the Milky Way texture from the three.js examples (MIT repository). 3D: three.js (MIT). Fonts: Inter, Orbitron, JetBrains Mono (SIL OFL).</p></div></div>';
    wire(root);
    $$('[data-k]', root).forEach(function (el) {
      el.addEventListener(el.type === 'range' ? 'input' : 'change', function () {
        var st = TM.settings(), k = el.getAttribute('data-k'); st[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value; TM.saveSettings(st);
        TM.Audio.apply(); TM.applyTheme(); if (k === 'muted') TM.renderTop(); if (k === 'sfx') TM.Audio.key(); if (k === 'reduceMotion') { if (st.reduceMotion) TM.Bg3D.pause(); else TM.Bg3D.start(); }
      });
    });
    $('#st-exp', root).onclick = function () { TM.download('typing-master-backup-' + TM.today() + '.json', JSON.stringify(TM.Store.exportAll(), null, 1)); };
    $('#st-imp', root).onchange = function () { var f = this.files[0]; if (!f) return; TM.readFile(f).then(function (t) { TM.Store.importAll(JSON.parse(t)); TM.toast(I('check') + ' Imported', 'good'); TM.applyTheme(); TM.renderTop(); }).catch(function (e) { TM.toast(esc(e.message), 'bad'); }); };
    $('#st-reset', root).onclick = function () { TM.confirm('Reset all progress of <b>' + esc(TM.Store.player().name) + '</b>? Export a backup first if you want to keep it.', function () { var id = TM.Store.activeId(), n = TM.Store.player().name; TM.Store.write(id, TM.blankPlayer(n)); TM.Store._cache = null; TM.applyTheme(); TM.renderTop(); TM.toast('Progress reset.', 'good'); }); };
  });
})(window.TM);
