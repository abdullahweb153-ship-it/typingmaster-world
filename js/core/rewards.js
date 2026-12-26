/* Levels (100), XP, coins, achievements, daily login, daily missions and unlockables.
   Note: rewards calculated in the browser can be changed by a determined user. When Supabase is configured,
   results are also sent to the server, which re-checks them (see supabase/schema.sql → tm_submit_result). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var R = TM.Rewards = {};

  /* ---------- levels ---------- */
  R.levelCfg = function () { return TM.content().settings.levels; };
  R.xpForLevel = function (L) { var c = R.levelCfg(); return c.base + c.step * (L - 1); };   // XP needed to go from L to L+1
  R.levelInfo = function (xp) {
    var c = R.levelCfg(), L = 1, need = R.xpForLevel(1), left = xp;
    while (L < c.count && left >= need) { left -= need; L++; need = R.xpForLevel(L); }
    return { level: L, into: L >= c.count ? need : left, need: need, max: L >= c.count, pct: L >= c.count ? 100 : Math.round(left / need * 100) };
  };
  R.totalXpFor = function (L) { var t = 0; for (var i = 1; i < L; i++) t += R.xpForLevel(i); return t; };

  /* ---------- core formulas (documented in README) ----------
     WPM       = (correct characters ÷ 5) ÷ minutes
     Raw WPM   = (all typed characters ÷ 5) ÷ minutes
     Accuracy  = correct keystrokes ÷ all keystrokes × 100  (corrected mistakes still count as mistakes) */
  R.wpm = function (correctChars, ms) { return ms > 0 ? (correctChars / 5) / (ms / 60000) : 0; };
  R.accuracy = function (correctKeys, totalKeys) { return totalKeys > 0 ? (correctKeys / totalKeys) * 100 : 100; };

  /* ---------- finishing a game ---------- */
  R.finish = function (res) {
    var p = TM.Store.player(); if (!p) return null;
    var cfg = TM.content().settings.rewards, diff = TM.content().settings.difficulty[res.difficulty || 'beginner'] || 1;
    var before = R.levelInfo(p.xp).level, wpm = Math.round(res.wpm), acc = TM.round(res.acc, 1), out = { bonuses: [], newAchievements: [] };
    var ac = TM.AntiCheat ? TM.AntiCheat.check(res) : { suspect: false, flags: [] };     // anti-cheat: suspicious results earn nothing and are flagged
    var valid = res.chars >= 5 && res.ms >= 1500 && wpm <= 250 && !ac.suspect;          // simple sanity check against impossible results
    var xp = valid ? Math.round(res.chars * cfg.xpPerChar * diff * (acc / 100)) : 0;
    var coins = valid ? Math.round((res.correctChars / 5) * cfg.coinPerWord * diff) : 0;
    if (valid && acc >= 95 && res.chars >= 40) { coins += cfg.accuracyBonus; out.bonuses.push({ label: 'Accuracy 95%+', coins: cfg.accuracyBonus }); }
    var prevBest = p.bests[res.mode] || 0;
    if (valid && wpm > prevBest && res.chars >= 20) { p.bests[res.mode] = wpm; if (prevBest > 0) { coins += cfg.bestBonus; out.bonuses.push({ label: 'New personal best', coins: cfg.bestBonus }); } out.newBest = true; }
    if (res.extraXp) xp += res.extraXp; if (res.extraCoins) { coins += res.extraCoins; out.bonuses.push({ label: res.extraLabel || 'Bonus', coins: res.extraCoins }); }
    p.xp += xp; p.coins += coins; p.games += 1; p.chars += res.chars; p.correctChars += res.correctChars; p.keystrokes += res.keys || res.chars; p.typingMs += res.ms;
    p.wpmSum += wpm; p.accSum += acc; if (wpm > p.bestWpm && res.chars >= 20) p.bestWpm = wpm;
    if (acc >= 100 && res.chars >= 50) p.records.perfect += 1;
    p.history.unshift({ mode: res.mode, label: res.label || res.mode, wpm: wpm, acc: acc, chars: res.chars, ms: Math.round(res.ms), xp: xp, coins: coins, at: Date.now() });
    p.history = p.history.slice(0, 200);
    if (TM.Sessions) TM.Sessions.record(p, res, { xp: xp, coins: coins, wpm: wpm, acc: acc, valid: valid, flags: ac.flags, suspect: ac.suspect });
    if (res.fingers) Object.keys(res.fingers).forEach(function (f) { var s = p.fingerStats[f] || (p.fingerStats[f] = { ok: 0, err: 0 }); s.ok += res.fingers[f].ok; s.err += res.fingers[f].err; });
    // missions
    R.ensureMissions(p);
    R.bumpMission(p, 'games', 1); R.bumpMission(p, 'chars', res.chars);
    if (acc >= 95 && res.chars >= 40) R.bumpMission(p, 'acc95', 1); if (wpm >= 30) R.bumpMission(p, 'wpm30', 1);
    out.xp = xp; out.coins = coins; out.wpm = wpm; out.acc = acc; out.valid = valid;
    var after = R.levelInfo(p.xp).level; if (after > before) out.levelUp = after;
    out.newAchievements = R.checkAchievements(p);
    TM.Store.save();
    if (TM.Online && TM.Online.enabled() && res.mode !== 'tournament' && res.mode !== 'assignment') TM.Online.submitResult(res).catch(function () { if (TM.toast) TM.toast('Saved on this device only. The server did not record this result.', 'bad', 4500); });
    return out;
  };

  /* ---------- achievements ---------- */
  R.statsFor = function (p) {
    var learnUnits = Object.keys(p.learn).filter(function (u) { return p.learn[u] && p.learn[u].passed; }).length;
    var fingerDone = Object.keys(p.finger).filter(function (k) { return p.finger[k] && p.finger[k].done; }).length;
    return { games: p.games, bestWpm: p.bestWpm, perfect: p.records.perfect, rainWords: p.records.rainWords, raceWins: p.records.raceWins, dailyStreak: p.daily.best,
      fingerDone: fingerDone, learnUnits: learnUnits, level: R.levelInfo(p.xp).level, chars: p.chars, maxMult: p.records.maxMult, mpRaces: p.records.mpRaces };
  };
  R.checkAchievements = function (p) {
    var s = R.statsFor(p), got = [];
    TM.content().achievements.forEach(function (a) {
      if (p.achievements[a.id]) return;
      var m = /^(\w+)\s*>=\s*(\d+)$/.exec(a.rule || ''); if (!m) return;
      if ((s[m[1]] || 0) >= Number(m[2])) { p.achievements[a.id] = Date.now(); p.coins += a.coins || 0; got.push(a); }
    });
    if (got.length) TM.Store.save();
    return got;
  };

  /* ---------- daily login reward ---------- */
  R.dailyLogin = function () {
    var p = TM.Store.player(); if (!p) return null; var t = TM.today();
    if (p.login.last === t) return null;
    var gap = p.login.last ? TM.daysBetween(p.login.last, t) : 99;
    p.login.streak = gap === 1 ? p.login.streak + 1 : 1; p.login.last = t;
    var table = TM.content().settings.rewards.dailyLogin, coins = table[Math.min(p.login.streak, table.length) - 1] || 10;
    p.coins += coins; TM.Store.save(); return { coins: coins, streak: p.login.streak };
  };

  /* ---------- daily missions ---------- */
  R.ensureMissions = function (p) { var t = TM.today(); if (p.missions.date !== t) p.missions = { date: t, progress: {}, claimed: {} }; };
  R.bumpMission = function (p, stat, n) { p.missions.progress[stat] = (p.missions.progress[stat] || 0) + n; };
  R.missions = function () {
    var p = TM.Store.player(); R.ensureMissions(p);
    return TM.content().settings.missions.map(function (m) { var v = p.missions.progress[m.stat] || 0; return { m: m, value: Math.min(v, m.goal), done: v >= m.goal, claimed: !!p.missions.claimed[m.id] }; });
  };
  R.claimMission = function (id) {
    var p = TM.Store.player(); R.ensureMissions(p); var row = R.missions().filter(function (x) { return x.m.id === id; })[0];
    if (!row || !row.done || row.claimed) return 0; p.missions.claimed[id] = true; p.coins += row.m.coins; TM.Store.save(); return row.m.coins;
  };

  /* ---------- daily challenge ---------- */
  R.dailyDone = function () { var p = TM.Store.player(); return !!(p && p.daily.done[TM.today()]); };
  R.completeDaily = function (score) {
    var p = TM.Store.player(), t = TM.today(); if (p.daily.done[t]) return null;
    var gap = p.daily.last ? TM.daysBetween(p.daily.last, t) : 99;
    p.daily.streak = gap === 1 ? p.daily.streak + 1 : 1; p.daily.last = t; p.daily.best = Math.max(p.daily.best, p.daily.streak); p.daily.done[t] = score;
    var d = TM.Daily.today(), cfg = TM.content().settings.modes.daily, coins = (d.coins || cfg.coins) + Math.min(p.daily.streak - 1, 6) * 5, xp = d.xp || cfg.xp;
    p.coins += coins; p.xp += xp; TM.Store.save(); return { coins: coins, xp: xp, streak: p.daily.streak };
  };

  /* ---------- unlockables (themes, keyboards, cars) ---------- */
  R.catalog = function (kind) { return TM.content()[kind] || []; };
  R.owns = function (kind, id) { var p = TM.Store.player(); return p.unlocks[kind].indexOf(id) >= 0; };
  R.buy = function (kind, id) {
    var p = TM.Store.player(), item = R.catalog(kind).filter(function (x) { return x.id === id; })[0];
    if (!item) throw new Error('Item not found.'); if (R.owns(kind, id)) return true;
    var lvl = R.levelInfo(p.xp).level;
    if (lvl < (item.level || 1)) throw new Error('Reach level ' + item.level + ' to unlock ' + item.name + '.');
    if (p.coins < (item.price || 0)) throw new Error('You need ' + item.price + ' coins (you have ' + p.coins + ').');
    p.coins -= item.price || 0; p.unlocks[kind].push(id); TM.Store.save(); return true;
  };
  R.equip = function (kind, id) { var p = TM.Store.player(); if (!R.owns(kind, id)) throw new Error('Unlock it first.'); var key = { themes: 'theme', keyboards: 'keyboard', cars: 'car' }[kind]; p.equip[key] = id; TM.Store.save(); };
})(window.TM);
