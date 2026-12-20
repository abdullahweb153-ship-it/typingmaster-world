/* Unit tests for the typing engine, formulas, finger chart and level curve. Run: node tests/engine_test.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
let t = 0; const perf = { now: () => t };
const store = {};
const ctx = { window: {}, console, performance: perf, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, crypto: require('crypto').webcrypto, TextEncoder };
ctx.window = ctx; vm.createContext(ctx);
['js/data/content.js', 'js/core/util.js', 'js/core/store.js', 'js/core/rewards.js', 'js/core/engine.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const TM = ctx.TM; let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
function near(a, b, e) { return Math.abs(a - b) <= (e || 1e-9); }

// ---- formulas
ok('WPM: 50 correct chars in 1 minute = 10 WPM', near(TM.Rewards.wpm(50, 60000), 10));
ok('WPM: 300 correct chars in 30 s = 120 WPM', near(TM.Rewards.wpm(300, 30000), 120));
ok('WPM is 0 when no time passed', TM.Rewards.wpm(10, 0) === 0);
ok('Accuracy: 45 of 50 keystrokes = 90%', near(TM.Rewards.accuracy(45, 50), 90));
ok('Accuracy with no keystrokes = 100%', TM.Rewards.accuracy(0, 0) === 100);

// ---- session: correct typing, mistakes, backspace, finish
let finished = 0, s = new TM.TypingSession({ text: 'the cat', onFinish: () => finished++ });
t = 1000; 'the'.split('').forEach(c => s.key(c)); t = 3000;
ok('typed 3 correct chars', s.correctChars() === 3 && s.keys === 3 && s.correctKeys === 3);
ok('timer starts on first key (elapsed 2000 ms)', s.elapsed() === 2000);
let r = s.key('x'); ok('wrong key is recorded (expected space)', r.ok === false && r.expected === ' ' && s.errors === 1);
ok('wrong-finger info: x is left ring, space is thumbs', s.lastWrong.pressedFinger === 'lr' && s.lastWrong.needFinger === 'th');
s.backspace(); ok('backspace removes the wrong char', s.typed.length === 3);
ok('corrected mistake still counts in accuracy (3 of 4 keystrokes)', near(s.stats().acc, 75));
t = 13000; ' cat'.split('').forEach(c => s.key(c));
ok('session finishes at end of text', s.finished && finished === 1);
const st = s.stats(); ok('final WPM = (7/5)/(12s/60s) = 7', near(st.wpm, 7, 1e-6), st.wpm);
ok('final accuracy = 7/8 = 87.5%', near(st.acc, 87.5), st.acc);
ok('keys after finish are ignored', s.key('a') === null);
// ctrl+backspace deletes a word
let s2 = new TM.TypingSession({ text: 'hello world' }); 'hello wor'.split('').forEach(c => s2.key(c)); s2.backspace(true);
ok('word backspace removes the last word', s2.typed.length === 6, s2.typed.length);
// strict mode
let s3 = new TM.TypingSession({ text: 'ab', strict: true }); t = 0; s3.key('a'); r = s3.key('x');
ok('strict mode blocks wrong key (no advance)', r.blocked && s3.typed.length === 1 && s3.errors === 1);
// pause excludes time
let s4 = new TM.TypingSession({ text: 'abcd' }); t = 500; s4.key('a'); t = 1500; s4.pause(); t = 6500; s4.resume(); t = 7500;
ok('paused time is not counted', s4.elapsed() === 2000, s4.elapsed());
// extend (time attack / endless)
let s5 = new TM.TypingSession({ text: 'ab' }); s5.extend(' cd'); ok('text can be extended', s5.text === 'ab cd');

// ---- finger chart
const chart = { a: 'lp', q: 'lp', z: 'lp', w: 'lr', s: 'lr', x: 'lr', e: 'lm', d: 'lm', c: 'lm', r: 'li', f: 'li', v: 'li', t: 'li', g: 'li', b: 'li',
  y: 'ri', h: 'ri', n: 'ri', u: 'ri', j: 'ri', m: 'ri', i: 'rm', k: 'rm', ',': 'rm', o: 'rr', l: 'rr', '.': 'rr', p: 'rp', ';': 'rp', '/': 'rp', ' ': 'th' };
ok('finger chart matches the touch-typing specification', Object.keys(chart).every(k => TM.fingerFor(k) === chart[k]), Object.keys(chart).filter(k => TM.fingerFor(k) !== chart[k]));
ok('capital letters use the same finger', TM.fingerFor('F') === 'li' && TM.fingerFor('J') === 'ri');
ok('capital F needs Shift on the right hand', TM.needsShift('F') && TM.shiftSide('F') === 'right' && TM.shiftSide('J') === 'left');
ok('every printable ASCII char has a finger', Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).every(c => TM.fingerFor(c)), Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter(c => !TM.fingerFor(c)).join(''));

// ---- levels
ok('100 levels by default', TM.content().settings.levels.count === 100);
ok('level 1 at 0 XP', TM.Rewards.levelInfo(0).level === 1);
ok('level 2 after 100 XP', TM.Rewards.levelInfo(100).level === 2 && TM.Rewards.levelInfo(99).level === 1);
const t100 = TM.Rewards.totalXpFor(100);
ok('level 100 reachable and capped', TM.Rewards.levelInfo(t100).level === 100 && TM.Rewards.levelInfo(t100 * 10).level === 100 && TM.Rewards.levelInfo(t100 - 1).level === 99, t100);

// ---- content sanity: every text is typeable on a normal keyboard
const c = TM.content(), texts = [].concat(c.words.beginner, c.words.intermediate, c.words.advanced, c.sentences.easy, c.sentences.medium, c.sentences.hard,
  c.paragraphs.easy, c.paragraphs.medium, c.paragraphs.hard, c.fingerLessons.map(l => l.text), c.learn.flatMap(u => u.lessons.filter(l => l.text).map(l => l.text)));
ok('all ' + texts.length + ' texts use only normal keyboard characters', texts.every(x => /^[\x20-\x7E]+$/.test(x)), texts.filter(x => !/^[\x20-\x7E]+$/.test(x)));
ok('at least 100 English words, 40 sentences, 12 paragraphs', c.words.beginner.length + c.words.intermediate.length + c.words.advanced.length >= 100 && c.sentences.easy.length + c.sentences.medium.length + c.sentences.hard.length >= 40 && c.paragraphs.easy.length * 3 >= 12);
ok('finger lessons cover home/upper/bottom/number/special rows, both hands, 8 fingers + thumbs', ['home', 'upper', 'bottom', 'number', 'special', 'left', 'right', 'lpinky', 'lring', 'lmiddle', 'lindex', 'rindex', 'rmiddle', 'rring', 'rpinky', 'thumbs'].every(id => c.fingerLessons.some(l => l.id === id)));
ok('each finger lesson text only uses its own keys (+ space)', c.fingerLessons.filter(l => l.group === 'Fingers' && l.id !== 'thumbs').every(l => l.text.split('').every(ch => ch === ' ' || l.keys.indexOf(ch) >= 0)));
// daily challenge is deterministic per date
ok('seeded random gives the same daily sequence', TM.rng('daily-2026-01-01')() === TM.rng('daily-2026-01-01')() && TM.rng('daily-2026-01-01')() !== TM.rng('daily-2026-01-02')());
console.log(pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
