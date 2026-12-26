/* V2 progress logic (no DOM, so it can be unit-tested in Node):
   session ledger, anti-cheat checks, analytics, goals, weekly seasons, period comparison,
   keyboard heatmap data, learning path, drill text and certificate rules.
   Everything is computed from the player's own real results on this device. Nothing is invented. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var F = TM.Feat = TM.Feat || {};
  var DAY = 86400000;
  F.DAY = DAY;

  /* ---------- calendar windows (local time) ---------- */
  F.startOfDay = function (t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  F.startOfWeek = function (t) { var d = new Date(F.startOfDay(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }; // Monday
  F.startOfMonth = function (t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
  F.weekKey = function (t) { return TM.today(new Date(F.startOfWeek(t))); };        // e.g. 2026-12-14 = week starting that Monday
  F.ranges = function (now) {
    now = now || Date.now();
    var w = F.startOfWeek(now), m = F.startOfMonth(now), pm = F.startOfMonth(new Date(m - DAY).getTime());
    return {
      thisWeek: { label: 'This week', from: w, to: w + 7 * DAY }, lastWeek: { label: 'Last week', from: w - 7 * DAY, to: w },
      thisMonth: { label: 'This month', from: m, to: F.startOfMonth(new Date(m + 40 * DAY).getTime()) }, lastMonth: { label: 'Last month', from: pm, to: m }
    };
  };

  /* ---------- session ledger ---------- */
  F.validSessions = function (p) { return (p.sessions || []).filter(function (s) { return s.valid; }); };
  function sample(tl, max) {
    if (!tl || !tl.length) return [];
    if (tl.length <= max) return tl.slice();
    var out = [], step = (tl.length - 1) / (max - 1);
    for (var i = 0; i < max; i++) out.push(tl[Math.round(i * step)]);
    return out;
  }
  /* Called from Rewards.finish for every finished run (single modes and multiplayer). */
  F.record = function (p, res, meta) {
    if (!p) return null;
    var s = { id: TM.uid(), mode: res.mode, label: res.label || res.mode, at: Date.now(), wpm: meta.wpm, acc: meta.acc,
      chars: res.chars, correctChars: res.correctChars, keys: res.keys, correctKeys: res.correctKeys, ms: Math.round(res.ms || 0),
      backspaces: res.backspaces || 0, xp: meta.xp || 0, coins: meta.coins || 0, valid: !!meta.valid, suspect: !!meta.suspect,
      flags: meta.flags || [], keyErr: res.keyErr || {}, keyTot: res.keyTot || {}, tl: sample(res.timeline, 300) };
    p.sessions = [s].concat(p.sessions || []).slice(0, 200);
    p.sessions.forEach(function (x, i) { if (i >= 30 && x.tl) delete x.tl; });       // replays are kept for the 30 newest runs only (storage)
    if (!meta.suspect) {                                                              // suspicious runs never feed the heatmap or learning path
      var ks = p.keyStats || (p.keyStats = {});
      Object.keys(res.keyTot || {}).forEach(function (k) {
        var e = ks[k] || (ks[k] = { tot: 0, err: 0 }); e.tot += res.keyTot[k]; e.err += (res.keyErr && res.keyErr[k]) || 0;
      });
    }
    return s;
  };

  /* ---------- anti-cheat: flags impossible or machine-like results (they earn no reward) ---------- */
  function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  function sd(a) { var m = mean(a); return Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))); }
  F.antiCheat = function (res) {
    var flags = [], tl = res.timeline || [];
    if (res.wpm > 220 && res.acc >= 99) flags.push('superhuman-speed');
    if (res.correctKeys > res.keys || res.correctChars > res.chars) flags.push('inconsistent-counts');
    var gaps = [];
    for (var i = 1; i < tl.length; i++) gaps.push(tl[i][0] - tl[i - 1][0]);
    if (gaps.length >= 40 && mean(gaps) < 300 && sd(gaps) < 6) flags.push('machine-rhythm');
    var run = 0, longest = 0;
    gaps.forEach(function (g) { run = g < 12 ? run + 1 : 0; if (run > longest) longest = run; });
    if (longest >= 25) flags.push('burst');
    return { suspect: flags.length > 0, flags: flags };
  };

  /* ---------- analytics ---------- */
  F.summarize = function (list) {
    var out = { games: 0, chars: 0, correctChars: 0, keys: 0, correctKeys: 0, backspaces: 0, bestWpm: 0, wpmSum: 0, accSum: 0, acc95: 0 };
    list.forEach(function (s) {
      if (!s.valid) return;
      out.games++; out.chars += s.chars; out.correctChars += s.correctChars; out.keys += s.keys; out.correctKeys += s.correctKeys;
      out.backspaces += s.backspaces || 0; out.bestWpm = Math.max(out.bestWpm, s.wpm); out.wpmSum += s.wpm; out.accSum += s.acc; if (s.acc >= 95) out.acc95++;
    });
    out.avgWpm = out.games ? Math.round(out.wpmSum / out.games) : 0;
    out.avgAcc = out.games ? TM.round(out.accSum / out.games, 1) : 0;
    out.errorRate = out.keys ? TM.round((out.keys - out.correctKeys) / out.keys * 100, 1) : 0;
    out.backPer100 = out.chars ? TM.round(out.backspaces / out.chars * 100, 1) : 0;
    return out;
  };
  F.inRange = function (p, r) { return (p.sessions || []).filter(function (s) { return s.at >= r.from && s.at < r.to; }); };
  /* Performance comparison: two periods, or the last N games against the N before them. */
  F.compareRanges = function (p, a, b) { return { a: F.summarize(F.inRange(p, a)), b: F.summarize(F.inRange(p, b)), aLabel: a.label, bLabel: b.label }; };
  F.compareLastN = function (p, n) {
    var v = F.validSessions(p);
    return { a: F.summarize(v.slice(0, n)), b: F.summarize(v.slice(n, 2 * n)), aLabel: 'Last ' + n + ' games', bLabel: 'The ' + n + ' before' };
  };
  /* Daily totals for the chart (last N days, valid games only). */
  F.dailySeries = function (p, days, now) {
    now = now || Date.now(); var out = [], today = F.startOfDay(now);
    for (var i = days - 1; i >= 0; i--) {
      var from = today - i * DAY, to = from + DAY, list = F.inRange(p, { from: from, to: to }), sm = F.summarize(list);
      out.push({ day: TM.today(new Date(from)).slice(5), games: sm.games, wpm: sm.avgWpm, acc: sm.avgAcc });
    }
    return out;
  };

  /* ---------- keyboard heatmap (merged upper/lower case) ---------- */
  F.KB_ROWS = ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'];
  F.keyCounts = function (p) {
    var out = {};
    Object.keys(p.keyStats || {}).forEach(function (k) {
      var c = k.length === 1 && /[A-Z]/.test(k) ? k.toLowerCase() : k, e = out[c] || (out[c] = { tot: 0, err: 0 });
      e.tot += p.keyStats[k].tot; e.err += p.keyStats[k].err;
    });
    return out;
  };
  F.keyRate = function (counts, ch) { var e = counts[ch]; return e && e.tot >= 3 ? e.err / e.tot : null; };
  F.weakKeys = function (p, n) {
    var c = F.keyCounts(p), out = [];
    Object.keys(c).forEach(function (k) { var e = c[k]; if (e.tot >= 5 && e.err / e.tot >= 0.08 && k.trim()) out.push({ key: k, rate: TM.round(e.err / e.tot * 100, 1), tot: e.tot }); });
    return out.sort(function (a, b) { return b.rate - a.rate; }).slice(0, n || 6);
  };

  /* ---------- learning path ---------- */
  F.recommend = function (p) {
    var v = F.validSessions(p).slice(0, 5), weak = F.weakKeys(p, 6);
    if (!v.length) return { level: 'beginner', avgWpm: 0, avgAcc: 0, weak: weak, why: 'Play a few games first. Then we can measure your speed and accuracy and suggest what to practise.' };
    var sm = F.summarize(v), level = sm.avgAcc >= 95 && sm.avgWpm >= 40 ? 'advanced' : sm.avgAcc >= 90 && sm.avgWpm >= 25 ? 'intermediate' : 'beginner';
    var why = 'Based on your last ' + v.length + ' games: ' + sm.avgWpm + ' WPM and ' + sm.avgAcc + '% accuracy.' + (weak.length ? ' Your weakest keys need extra practice.' : '');
    return { level: level, avgWpm: sm.avgWpm, avgAcc: sm.avgAcc, weak: weak, why: why };
  };
  F.pathSteps = function (p) {
    var r = F.recommend(p), steps = [];
    steps.push({ id: 'drill', title: 'Drill your weakest keys', detail: r.weak.length ? 'Focus keys: ' + r.weak.map(function (w) { return w.key === ' ' ? 'Space' : w.key; }).join(', ') : 'No weak keys yet. Keep playing to find them.', action: 'drill', enabled: r.weak.length > 0 });
    steps.push({ id: 'words', title: 'Words at ' + r.level, detail: 'Short words at your recommended level.', action: 'words:' + r.level, enabled: true });
    steps.push({ id: 'sentences', title: 'Sentences at ' + (r.level === 'beginner' ? 'easy' : r.level === 'intermediate' ? 'medium' : 'hard'), detail: 'Full sentences with real punctuation.', action: 'sentences:' + (r.level === 'beginner' ? 'easy' : r.level === 'intermediate' ? 'medium' : 'hard'), enabled: true });
    steps.push({ id: 'paragraph', title: 'Paragraph challenge', detail: 'Long text. Try to keep above 95% accuracy.', action: 'paragraph:' + (r.level === 'beginner' ? 'easy' : r.level === 'intermediate' ? 'medium' : 'hard'), enabled: true });
    return steps;
  };
  /* Practice text built only from real words that contain the weak keys (no random gibberish when real words exist). */
  F.drillText = function (keys, n, rnd) {
    var content = TM.content().words || {}, seen = {}, pool = [];
    Object.keys(content).forEach(function (lvl) { (content[lvl] || []).forEach(function (w) { if (!seen[w]) { seen[w] = 1; pool.push(w); } }); });
    var want = (keys || []).map(function (k) { return String(k).toLowerCase(); });
    var hits = want.length ? pool.filter(function (w) { return want.some(function (k) { return w.toLowerCase().indexOf(k) >= 0; }); }) : pool;
    if (!hits.length) hits = pool;
    var out = []; for (var i = 0; i < (n || 30); i++) out.push(TM.pick(hits, rnd));
    return out.join(' ');
  };

  /* ---------- goals (daily and weekly) ---------- */
  F.goalStatus = function (p, now) {
    now = now || Date.now();
    var dFrom = F.startOfDay(now), wFrom = F.startOfWeek(now), t = p.goals || {};
    var d = F.summarize(F.inRange(p, { from: dFrom, to: dFrom + DAY })), w = F.summarize(F.inRange(p, { from: wFrom, to: wFrom + 7 * DAY }));
    function item(label, cur, target) { target = target || 0; return { label: label, cur: cur, target: target, done: cur >= target, pct: target ? Math.min(100, Math.round(cur / target * 100)) : 100 }; }
    var dt = t.daily || {}, wt = t.weekly || {};
    return {
      daily: [item('Games today', d.games, dt.games), item('Correct characters today', d.correctChars, dt.chars)],
      weekly: [item('Games this week', w.games, wt.games), item('Correct characters this week', w.correctChars, wt.chars), item('Best WPM this week', w.bestWpm, wt.wpm)]
    };
  };

  /* ---------- weekly seasons (ranking between the players on THIS device) ---------- */
  F.seasonPoints = function (p, from) { return F.inRange(p, { from: from, to: from + 7 * DAY }).filter(function (s) { return s.valid; }).reduce(function (a, s) { return a + (s.xp || 0); }, 0); };
  F.seasonBoard = function (players, from) {
    return players.map(function (x) { return { id: x.id, name: x.data.name, points: F.seasonPoints(x.data, from) }; })
      .sort(function (a, b) { return b.points - a.points; });
  };
  F.SEASON_REWARD = 200;
  /* Awards the coins once per closed week, only to the top player on this device, only if they earned points. */
  F.closeSeason = function (p, board, weekFrom, activeId) {
    var key = TM.today(new Date(weekFrom)), top = board[0];
    if (!top || top.id !== activeId || top.points <= 0) return null;
    p.seasons = p.seasons || { awarded: {} }; p.seasons.awarded = p.seasons.awarded || {};
    if (p.seasons.awarded[key]) return null;
    p.seasons.awarded[key] = { coins: F.SEASON_REWARD, points: top.points, at: Date.now() };
    p.coins += F.SEASON_REWARD;
    return p.seasons.awarded[key];
  };

  /* ---------- certificate rules (earned only from real results) ---------- */
  F.CERT = { minGames: 10, minAcc: 90, minWpm: 30, minChars: 100 };
  F.certProgress = function (p) {
    var q = F.validSessions(p).filter(function (s) { return s.acc >= F.CERT.minAcc && s.chars >= F.CERT.minChars; }).slice(0, F.CERT.minGames);
    var bestWpm = q.reduce(function (m, s) { return Math.max(m, s.wpm); }, 0);
    var avgAcc = q.length ? TM.round(q.reduce(function (a, s) { return a + s.acc; }, 0) / q.length, 1) : 0;
    var eligible = q.length >= F.CERT.minGames && bestWpm >= F.CERT.minWpm;
    return { qualifying: q.length, need: Math.max(0, F.CERT.minGames - q.length), bestWpm: bestWpm, avgAcc: avgAcc, eligible: eligible, needWpm: bestWpm < F.CERT.minWpm };
  };

  /* ---------- Urdu / RTL helper ---------- */
  F.isRtl = function (text) { return /[\u0600-\u06FF]/.test(String(text || '')); };

  /* Entry points used by core/rewards.js */
  TM.AntiCheat = { check: function (res) { return F.antiCheat(res); } };
  TM.Sessions = { record: function (p, res, meta) { return F.record(p, res, meta); } };
})(window.TM);
