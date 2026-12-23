/* Typing engine: one TypingSession per run. Handles keystrokes, Backspace, live WPM / accuracy and per-key / per-finger stats.
   The engine only knows which finger SHOULD press a key (touch-typing chart). A normal keyboard cannot tell which finger
   was really used, so finger statistics mean "keys that belong to this finger". */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  /* Standard touch-typing finger chart (QWERTY). lp/lr/lm/li = left pinky/ring/middle/index, ri/rm/rr/rp = right, th = thumbs. */
  var FINGERS = { lp: 'Left pinky', lr: 'Left ring', lm: 'Left middle', li: 'Left index', ri: 'Right index', rm: 'Right middle', rr: 'Right ring', rp: 'Right pinky', th: 'Thumbs' };
  var CHART = {
    lp: '`1qaz~!QAZ', lr: '2wsx@WSX', lm: '3edc#EDC', li: '4rfv5tgb$RFV%TGB',
    ri: '6yhn7ujm^YHN&UJM', rm: '8ik,*IK<', rr: '9ol.(OL>', rp: '0p;/-[\'=]\\)P:?_{"+}|', th: ' '
  };
  var MAP = {}; Object.keys(CHART).forEach(function (f) { CHART[f].split('').forEach(function (c) { MAP[c] = f; }); });
  var SHIFTED = '~!@#$%^&*()_+{}|:"<>?ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  TM.FINGERS = FINGERS;
  TM.fingerFor = function (ch) { return MAP[ch] || null; };
  TM.needsShift = function (ch) { return SHIFTED.indexOf(ch) >= 0; };
  /* Which Shift key to use: the opposite hand's pinky. */
  TM.shiftSide = function (ch) { var f = MAP[ch]; return f && f.charAt(0) === 'l' ? 'right' : 'left'; };

  function Session(opts) {
    this.text = opts.text || ''; this.strict = !!opts.strict; this.onChange = opts.onChange || function () {}; this.onFinish = opts.onFinish || function () {};
    this.typed = []; this.keys = 0; this.correctKeys = 0; this.errors = 0; this.started = 0; this.ended = 0; this.finished = false;
    this.keyErr = {}; this.keyTot = {}; this.backspaces = 0; this.timeline = []; this.fingers = {}; this.lastWrong = null; this.timeLimit = opts.timeLimit || 0; this.paused = 0; this.pausedAt = 0;
  }
  Session.prototype.elapsed = function () {
    if (!this.started) return 0; var end = this.ended || (this.pausedAt || performance.now()); return Math.max(0, end - this.started - this.paused);
  };
  Session.prototype.pause = function () { if (this.started && !this.pausedAt && !this.finished) this.pausedAt = performance.now(); };
  Session.prototype.resume = function () { if (this.pausedAt) { this.paused += performance.now() - this.pausedAt; this.pausedAt = 0; } };
  Session.prototype.correctChars = function () { var n = 0; for (var i = 0; i < this.typed.length; i++) if (this.typed[i].ok) n++; return n; };
  Session.prototype.stats = function () {
    var ms = this.elapsed(), cc = this.correctChars();
    return { ms: ms, chars: this.typed.length, correctChars: cc, keys: this.keys, errors: this.errors, wrongNow: this.typed.length - cc,
      wpm: TM.Rewards.wpm(cc, ms), raw: TM.Rewards.wpm(this.typed.length, ms), acc: TM.Rewards.accuracy(this.correctKeys, this.keys),
      progress: this.text.length ? this.typed.length / this.text.length : 0 };
  };
  Session.prototype.expected = function () { return this.text.charAt(this.typed.length); };
  /* Returns {ok, expected, ch} or null if ignored. */
  Session.prototype.key = function (ch) {
    if (this.finished || this.pausedAt) return null;
    if (this.typed.length >= this.text.length) return null;
    if (!this.started) this.started = performance.now();
    var exp = this.expected(), ok = ch === exp, f = MAP[exp] || 'th';
    this.keys++; this.keyTot[exp] = (this.keyTot[exp] || 0) + 1; var fs = this.fingers[f] || (this.fingers[f] = { ok: 0, err: 0 });
    if (ok) { this.correctKeys++; fs.ok++; } else { this.errors++; fs.err++; this.keyErr[exp] = (this.keyErr[exp] || 0) + 1; this.noteMiss(); this.lastWrong = { ch: ch, exp: exp, pressedFinger: MAP[ch] || null, needFinger: f }; }
    if (!ok && this.strict) { this.onChange(this); return { ok: false, expected: exp, ch: ch, blocked: true }; }
    this.typed.push({ ch: ch, ok: ok });
    if (this.timeline.length < 2500) this.timeline.push([Math.round(this.elapsed()), this.correctChars()]);   // for ghost replay & rhythm checks
    this.onChange(this);
    if (this.typed.length >= this.text.length) this.finish();
    return { ok: ok, expected: exp, ch: ch };
  };
  /* Mistake review: remember the word being typed when a wrong key was pressed (once per position in this run). */
  Session.prototype.noteMiss = function () {
    var i = this.typed.length, a = this.text.lastIndexOf(' ', i - 1) + 1, b = this.text.indexOf(' ', i);
    if (i === 0) a = 0;
    var w = this.text.slice(a, b < 0 ? this.text.length : b);
    if (!w || this.lastMissAt === a) return;
    this.lastMissAt = a; (this.missed || (this.missed = [])).push(w);
  };
  Session.prototype.backspace = function (word) {
    if (this.finished || !this.typed.length || this.pausedAt) return;
    if (word) { while (this.typed.length && this.typed[this.typed.length - 1].ch === ' ') this.typed.pop(); while (this.typed.length && this.typed[this.typed.length - 1].ch !== ' ') this.typed.pop(); }
    else this.typed.pop();
    this.backspaces++;
    this.onChange(this);
  };
  Session.prototype.extend = function (more) { this.text += more; };
  Session.prototype.finish = function () { if (this.finished) return; this.finished = true; this.ended = performance.now(); if (this.missed && TM.Mistakes) TM.Mistakes.add(this.missed); if (this.pausedAt) { this.paused += this.ended - this.pausedAt; this.pausedAt = 0; } this.onChange(this); this.onFinish(this); };
  TM.TypingSession = Session;

  /* Turns a keyboard event into a typed character, Backspace, or null. Ignores shortcuts (Ctrl / Alt / Cmd). */
  TM.keyFromEvent = function (e) {
    if (e.ctrlKey && e.key === 'Backspace') return { back: true, word: true };
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    if (e.key === 'Backspace') return { back: true };
    if (e.key && e.key.length === 1) return { ch: e.key };
    return null;
  };
})(window.TM);
