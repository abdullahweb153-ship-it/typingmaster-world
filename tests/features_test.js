/* Unit tests for the V2 progress logic (ledger, anti-cheat, goals, seasons, comparison, heatmap, learning path,
   drill text, certificate rules) using the real game code. Run: node tests/features_test.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
let now = Date.UTC(2026, 11, 23, 10, 0, 0);                       // fixed clock (Wed 23 Dec 2026)
const perf = { now: () => now };
const store = {};
const ctx = { console, performance: perf, Date: class extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  document: { documentElement: { style: { setProperty() {} } } }, navigator: {}, setTimeout, clearTimeout };
ctx.window = ctx; vm.createContext(ctx);
['js/data/content.js', 'js/core/util.js', 'js/core/store.js', 'js/core/rewards.js', 'js/core/engine.js', 'js/features/progress.js']
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const TM = ctx.TM, F = TM.Feat;
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }

/* deterministic pseudo-random for human-like timing */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function humanTimeline(n) { const out = []; let t = 0, ok = 0; for (let i = 0; i < n; i++) { t += 80 + Math.round(rnd() * 120); ok++; out.push([t, ok]); } return out; }
function machineTimeline(n) { const out = []; for (let i = 0; i < n; i++) out.push([i * 40 + 1000, i + 1]); return out; }
function baseRes(over) { return Object.assign({ mode: 'practice', label: 'Typing Practice', chars: 200, correctChars: 190, keys: 205, correctKeys: 195, ms: 60000, wpm: 38, acc: 95.1, backspaces: 3,
  keyTot: { a: 10, s: 8, ' ': 20 }, keyErr: { a: 2 }, timeline: humanTimeline(120) }, over || {}); }

/* ---- profile ---- */
const id = TM.Store.createProfile('Ali');
const p = TM.Store.player();
ok('new player has the V2 fields', Array.isArray(p.sessions) && p.goals && p.goals.daily.games === 2 && Array.isArray(p.customTests), p.goals);

/* ---- anti-cheat ---- */
ok('human rhythm is NOT flagged', F.antiCheat(baseRes()).suspect === false, F.antiCheat(baseRes()));
ok('machine-like rhythm IS flagged', F.antiCheat(baseRes({ timeline: machineTimeline(80) })).flags.indexOf('machine-rhythm') >= 0);
const burst = []; let tt = 0; for (let i = 0; i < 40; i++) { tt += 5; burst.push([tt, i + 1]); }
ok('a burst of 25+ keys under 12 ms is flagged', F.antiCheat(baseRes({ timeline: burst })).flags.indexOf('burst') >= 0);
ok('superhuman speed at 99%+ accuracy is flagged', F.antiCheat(baseRes({ wpm: 240, acc: 99.5 })).flags.indexOf('superhuman-speed') >= 0);
ok('fast but honest 120 WPM at 97% is NOT flagged', !F.antiCheat(baseRes({ wpm: 120, acc: 97 })).suspect);
ok('impossible counts are flagged', F.antiCheat(baseRes({ correctKeys: 999 })).flags.indexOf('inconsistent-counts') >= 0);

/* ---- Rewards.finish: suspicious result gives no XP / coins and is stored as suspect ---- */
const coinsBefore = TM.Store.player().coins, xpBefore = TM.Store.player().xp;
const outBad = TM.Rewards.finish(baseRes({ timeline: machineTimeline(80), mode: 'practice' }));
ok('suspicious run earns 0 XP and 0 coins', outBad.xp === 0 && outBad.coins === 0 && outBad.valid === false, outBad);
ok('suspicious run is stored in the ledger as suspect', TM.Store.player().sessions[0].suspect === true && TM.Store.player().sessions[0].flags.indexOf('machine-rhythm') >= 0);
ok('suspicious run does not change the heatmap data', !TM.Store.player().keyStats.a || TM.Store.player().keyStats.a.tot === 0 || Object.keys(TM.Store.player().keyStats).length === 0, TM.Store.player().keyStats);
const outOk = TM.Rewards.finish(baseRes());
ok('honest run earns XP and is valid', outOk.valid === true && outOk.xp > 0, outOk);
ok('honest run is stored with its per-key counts', TM.Store.player().sessions[0].valid === true && TM.Store.player().keyStats.a.tot === 10);

/* ---- heatmap / weak keys ---- */
let pl = TM.Store.player();
pl.keyStats = { a: { tot: 20, err: 4 }, A: { tot: 10, err: 1 }, s: { tot: 50, err: 1 }, q: { tot: 3, err: 3 }, ' ': { tot: 30, err: 0 } };
const counts = F.keyCounts(pl);
ok('upper and lower case keys merge in the heatmap', counts.a.tot === 30 && counts.a.err === 5, counts.a);
ok('keys with fewer than 3 presses have no rate', F.keyRate(counts, 'z') === null && F.keyRate(F.keyCounts({ keyStats: { q: { tot: 2, err: 2 } } }), 'q') === null);
const weak = F.weakKeys(pl);
ok('weak keys: rate ≥ 8% and at least 5 presses, sorted worst first', weak.length === 1 && weak[0].key === 'a' && weak[0].rate === 16.7, weak);

/* ---- learning path ---- */
const rec = F.recommend(pl);
ok('learning path suggests a level from recent results', ['beginner', 'intermediate', 'advanced'].indexOf(rec.level) >= 0 && rec.weak.length === 1, rec);
const steps = F.pathSteps(pl);
ok('learning path has four steps and a drill step when weak keys exist', steps.length === 4 && steps[0].enabled === true);
const drill = F.drillText(['a'], 30, rnd);
const drillWords = drill.split(' ');
ok('drill text is 30 real words, all containing the weak key', drillWords.length === 30 && drillWords.every(w => w.indexOf('a') >= 0), drillWords.slice(0, 5));

/* ---- ledger helper: build sessions at known times ---- */
function addSession(p, at, o) {
  const s = Object.assign({ id: TM.uid(), mode: 'practice', label: 'x', at: at, wpm: 30, acc: 92, chars: 150, correctChars: 140, keys: 152, correctKeys: 143, ms: 60000, backspaces: 2, xp: 40, coins: 10, valid: true, suspect: false, flags: [], keyErr: {}, keyTot: {} }, o || {});
  p.sessions = [s].concat(p.sessions || []); return s;
}
const q = TM.Store.player(); q.sessions = []; q.keyStats = {};
const dayStart = F.startOfDay(now);
// the ledger keeps newest first, so add the oldest session first
addSession(q, now - 40 * F.DAY, { wpm: 22, acc: 85, chars: 90, correctChars: 80 });           // last month (Nov)
addSession(q, now - 8 * F.DAY, { wpm: 40, acc: 97, chars: 300, correctChars: 290 });          // last week
addSession(q, now - 1000 * 60 * 60 * 3, { wpm: 28, acc: 90, chars: 120, correctChars: 110 }); // today
addSession(q, now - 1000 * 60, { wpm: 35, acc: 96, chars: 180, correctChars: 170 });        // today

/* ---- goals ---- */
const gs = F.goalStatus(q, now);
ok('daily goals count only today’s valid games', gs.daily[0].cur === 2 && gs.daily[1].cur === 280, gs.daily);
ok('weekly goal progress is correct', gs.weekly[0].cur >= 2 && gs.weekly[1].target === 3000, gs.weekly);
ok('a goal is done when current reaches target', gs.daily[0].done === true && gs.daily[0].pct === 100 && gs.daily[1].done === false, gs.daily);

/* ---- ranges and comparison ---- */
const r = F.ranges(now);
ok('week starts on Monday', new Date(r.thisWeek.from).getDay() === 1, new Date(r.thisWeek.from).toString());
ok('this week contains today and last week does not', now >= r.thisWeek.from && now < r.thisWeek.to && !(now >= r.lastWeek.from && now < r.lastWeek.to));
const cmp = F.compareRanges(q, r.thisWeek, r.lastWeek);
ok('comparison counts games per period', cmp.a.games === 2 && cmp.b.games === 1, cmp);
ok('comparison averages are right', cmp.a.avgWpm === 32 && cmp.b.avgWpm === 40, cmp.a);
const cn = F.compareLastN(q, 2);
ok('compare last 2 games with the 2 before', cn.a.games === 2 && cn.b.games === 2 && cn.a.avgWpm === 32 && cn.b.avgWpm === 31, cn);
const series = F.dailySeries(q, 7, now);
ok('daily series has one row per day, today last', series.length === 7 && series[6].games === 2, series.map(s => s.games));

/* ---- seasons (this device only) ---- */
q.xp = q.xp; const weekFrom = F.startOfWeek(now);
const saraSession = { at: now - 1000, valid: true, xp: 90 };
const board = F.seasonBoard([{ id: id, data: q }, { id: 'other', data: { name: 'Sara', sessions: [saraSession] } }], weekFrom);
ok('season board ranks players on this device by XP this week', board[0].name === 'Sara' && board[0].points === 90 && board[1].name === 'Ali' && board[1].points === 80, board);
q.seasons = { awarded: {} };
const before = q.coins;
const lastWeek = F.startOfWeek(now - 7 * F.DAY);
ok('no season reward when the active player is not top', F.closeSeason(q, board, weekFrom, id) === null && q.coins === before);
const board2 = [{ id: id, points: 80, name: 'Ali' }, { id: 'other', points: 10, name: 'Sara' }];
const aw = F.closeSeason(q, board2, lastWeek, id);
ok('season reward is paid to the top player', aw && q.coins === before + F.SEASON_REWARD, aw);
ok('season reward is paid only once per week', F.closeSeason(q, board2, lastWeek, id) === null);

/* ---- certificate rules ---- */
const c0 = F.certProgress({ sessions: [] });
ok('certificate: nothing earned without results', c0.eligible === false && c0.need === 10 && c0.qualifying === 0);
const cp = { sessions: [] };
for (let i = 0; i < 10; i++) addSession(cp, now - i * 1000, { wpm: 31, acc: 93, chars: 150, correctChars: 140 });
ok('certificate: 10 qualifying games with 30+ WPM are eligible', F.certProgress(cp).eligible === true, F.certProgress(cp));
const cs = { sessions: [] };
for (let i = 0; i < 10; i++) addSession(cs, now - i * 1000, { wpm: 20, acc: 95, chars: 150, correctChars: 140 });
ok('certificate: slow typists (under 30 WPM) are not eligible', F.certProgress(cs).eligible === false && F.certProgress(cs).needWpm === true);
const cl = { sessions: [] };
for (let i = 0; i < 10; i++) addSession(cl, now - i * 1000, { wpm: 40, acc: 80, chars: 150, correctChars: 120 });
ok('certificate: low accuracy games do not count', F.certProgress(cl).qualifying === 0);

/* ---- RTL helper ---- */
ok('Urdu text is detected as RTL', F.isRtl('یہ ایک جملہ ہے') === true && F.isRtl('plain english') === false);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
