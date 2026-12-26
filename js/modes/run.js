/* Generic typing run used by: Typing Practice, Time Attack, Sentence Challenge, Paragraph Challenge, Endless,
   Daily Challenge, Learn Typing lessons and Finger Training. Each mode passes a config to TM.Run.start(). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$;

  /* ---------- text sources ---------- */
  TM.Texts = {
    words: function (level, n, rnd) { var w = TM.content().words[level] || TM.content().words.beginner; var out = []; for (var i = 0; i < n; i++) out.push(TM.pick(w, rnd)); return out.join(' '); },
    sentences: function (diff, n, rnd) { return TM.shuffle(TM.content().sentences[diff] || [], rnd).slice(0, n); },
    paragraph: function (diff, rnd) { return TM.pick(TM.content().paragraphs[diff] || TM.content().paragraphs.easy, rnd); },
    /* Endless: word pool gets harder as the score grows. */
    endlessWord: function (score) { var w = TM.content().words; var pool = score < 150 ? w.beginner : score < 450 ? w.beginner.concat(w.intermediate) : score < 900 ? w.intermediate.concat(w.advanced) : w.advanced; return TM.pick(pool); }
  };
  TM.Daily = {
    today: function () {
      var t = TM.today(), fixed = (TM.content().daily || []).filter(function (d) { return d.date === t && d.text; })[0];
      if (fixed) return { text: fixed.text, coins: fixed.coins, xp: fixed.xp, fixed: true };
      var rnd = TM.rng('daily-' + t), s = TM.content().sentences, pool = s.medium.concat(s.hard);
      return { text: TM.shuffle(pool, rnd).slice(0, 2).join(' ') };
    }
  };

  /* ---------- the run screen ---------- */
  TM.Run = {};
  TM.Run.start = function (cfg) { TM.go('run', cfg); };

  TM.register('run', function (root, cfg) {
    var st = TM.settings(), parts = cfg.parts || [cfg.text || ''], partIdx = 0, agg = { keys: 0, correctKeys: 0, chars: 0, correctChars: 0, ms: 0, errors: 0, fingers: {}, keyErr: {}, keyTot: {}, backspaces: 0, timeline: [] };
    var stream = !!cfg.stream, timeLimit = cfg.timeLimit || 0, endless = cfg.mode === 'endless', fingerMode = !!cfg.fingerMode;
    var showKb = fingerMode || cfg.showKeyboard || st.showKeyboard, kb = null, session = null, timer = 0, done = false, spans = [], lastCur = 0;
    var urdu = cfg.mode === 'urdu';
    var score = 0, streak = 0, mult = 1, maxMult = 1, wordErr = false, wordStart = 0, wrongRow = 0;
    root.innerHTML =
      '<div class="head"><button class="btn sm back" id="r-back">' + TM.icon('arrow-left') + ' Back</button><h2>' + TM.icon(cfg.icon || 'keyboard') + ' ' + TM.esc(cfg.title) + '</h2>' +
      '<span class="sp" style="flex:1"></span>' + (parts.length > 1 ? '<span class="chip" id="r-part"></span>' : '') + (cfg.sub ? '<p>' + cfg.sub + '</p>' : '') + '</div>' +
      (cfg.vocab ? '<div class="vocab" id="r-vocab"></div>' : '') +
      '<div class="hud">' + stat('wpm', 'WPM', '0') + stat('acc', 'Accuracy', '100%', 'acc') + stat('time', timeLimit ? 'Time left' : 'Time', timeLimit ? TM.fmtTime(timeLimit * 1000) : '0:00') +
      stat('ok', 'Correct chars', '0', 'good') + stat('bad', 'Mistakes', '0', 'bad') + (endless ? stat('score', 'Score  <span class="mult" id="r-mult">x1</span>', '0') : stat('prog', stream ? 'Words' : 'Progress', stream ? '0' : '0%')) + '</div>' +
      '<div class="typebox" id="r-box"><div class="text' + (st.caret === 'block' ? ' caret-block' : '') + '" id="r-text"' + (urdu ? ' dir="rtl" lang="ur"' : '') + ' style="--fs:' + st.fontSize + 'px"></div>' +
      '<div class="hint" id="r-hint">' + TM.icon('keyboard') + '&nbsp; Start typing to begin – the timer starts on your first key</div></div>' +
      (stream ? '' : '<div class="progress"><i id="r-bar"></i></div>') +
      (fingerMode ? '<div class="warn okk" id="r-warn">' + TM.icon('hand') + ' Place your fingers on the home row: A S D F — J K L ;</div>' : '') +
      '<div class="runbar"><button class="btn sm" id="r-restart">' + TM.icon('rotate-right') + ' Restart</button>' +
      (endless || stream ? '<button class="btn sm" id="r-finish">' + TM.icon('flag-checkered') + ' Finish</button>' : '') +
      '<button class="btn sm" id="r-kb">' + TM.icon('keyboard') + ' ' + (showKb ? 'Hide' : 'Show') + ' keyboard</button>' +
      '<span class="muted small">Esc = pause / quit · Backspace fixes mistakes' + (st.strict ? ' · Strict mode: wrong keys are not accepted' : '') + '</span></div>' +
      '<div class="kbwrap" id="r-kbw"></div>';
    function stat(id, label, val, cls) { return '<div class="stat ' + (cls || '') + '"><small>' + label + '</small><b id="r-' + id + '">' + val + '</b></div>'; }
    var textEl = $('#r-text', root);

    function newSession() {
      var text = parts[partIdx];
      if (stream) { text = ''; for (var i = 0; i < 40; i++) text += (i ? ' ' : '') + (endless ? TM.Texts.endlessWord(0) : TM.Texts.words(cfg.level || 'beginner', 1)); }
      session = new TM.TypingSession({ text: text, strict: st.strict, onChange: update, onFinish: partDone });
      spans = []; textEl.innerHTML = ''; appendSpans(0); lastCur = 0; textEl.scrollTop = 0; wordStart = 0; wordErr = false;
      if (cfg.vocab) showVocab();
      if (parts.length > 1) $('#r-part', root).textContent = (cfg.partLabel || 'Part') + ' ' + (partIdx + 1) + ' / ' + parts.length;
      update();
    }
    function appendSpans(from) {
      var frag = document.createDocumentFragment();
      for (var i = from; i < session.text.length; i++) { var s = document.createElement('span'); s.textContent = session.text[i]; frag.appendChild(s); spans.push(s); }
      textEl.appendChild(frag);
    }
    function showVocab() {
      var words = session.text.split(' '), pos = session.typed.length, acc = 0, cur = words[0];
      for (var i = 0; i < words.length; i++) { if (pos <= acc + words[i].length) { cur = words[i]; break; } acc += words[i].length + 1; }
      var v = (TM.content().vocabulary || []).filter(function (x) { return x.word === cur.replace(/[^a-zA-Z]/g, ''); })[0];
      if (v) $('#r-vocab', root).innerHTML = TM.emoji('1f4da') + '<div><b>' + TM.esc(v.word) + '</b> – ' + TM.esc(v.meaning) + '<br><small class="muted">Example: ' + TM.esc(v.example) + '</small></div>';
    }
    function paint(i) {
      var s = spans[i]; if (!s) return; var t = session.typed[i], cls = '';
      if (t) cls = t.ok ? 'ok' : ('no' + (session.text[i] === ' ' ? ' sp' : '')); if (i === session.typed.length && !session.finished) cls += ' cur';
      s.className = cls;
    }
    function update() {
      if (!session) return;
      var n = session.typed.length, a = Math.min(lastCur, n) - 1, b = Math.max(lastCur, n) + 1;
      for (var i = Math.max(0, a); i <= Math.min(spans.length - 1, b); i++) paint(i); lastCur = n;
      var cur = spans[n]; if (cur) { var lh = parseFloat(getComputedStyle(textEl).lineHeight) || 40, top = cur.offsetTop - textEl.offsetTop; var want = Math.max(0, top - lh); if (Math.abs(textEl.scrollTop - want) > 2) textEl.scrollTop = want; }
      if (kb) kb.highlight(session.finished ? null : session.expected());
      if (stream && session.text.length - n < 80) { var more = ''; for (var j = 0; j < 20; j++) more += ' ' + (endless ? TM.Texts.endlessWord(score) : TM.Texts.words(cfg.level || 'beginner', 1)); var from = session.text.length; session.extend(more); appendSpans(from); }
      hud();
    }
    function totals() {
      var s = session ? session.stats() : { keys: 0, ms: 0, chars: 0, correctChars: 0 };
      var keys = agg.keys + (session ? session.keys : 0), ck = agg.correctKeys + (session ? session.correctKeys : 0), ms = agg.ms + s.ms, cc = agg.correctChars + s.correctChars;
      return { keys: keys, correctKeys: ck, ms: ms, chars: agg.chars + s.chars, correctChars: cc, errors: agg.errors + (session ? session.errors : 0),
        wpm: TM.Rewards.wpm(cc, ms), acc: TM.Rewards.accuracy(ck, keys), progress: s.progress };
    }
    function hud() {
      var t = totals();
      $('#r-wpm', root).textContent = Math.round(t.wpm); $('#r-acc', root).textContent = TM.round(t.acc, 1) + '%';
      $('#r-time', root).textContent = timeLimit ? TM.fmtTime(Math.max(0, timeLimit * 1000 - t.ms)) : TM.fmtTime(t.ms);
      $('#r-ok', root).textContent = t.correctChars; $('#r-bad', root).textContent = t.errors;
      if (endless) { $('#r-score', root).textContent = score; $('#r-mult', root).textContent = 'x' + mult; }
      else if (stream) $('#r-prog', root).textContent = session ? session.text.slice(0, session.typed.length).split(' ').length - 1 : 0;
      else { var pr = parts.length > 1 ? (partIdx + t.progress) / parts.length : t.progress; $('#r-prog', root).textContent = Math.round(pr * 100) + '%'; $('#r-bar', root).style.width = (pr * 100) + '%'; }
    }
    function tick() {
      hud();
      if (timeLimit && session && session.started && totals().ms >= timeLimit * 1000) { session.finish(); }
    }
    function partDone(sess) {
      var s = sess.stats(); agg.typed = (agg.typed || '') + sess.typed.map(function (c) { return c.ch; }).join(''); var offMs = agg.ms, offOk = agg.correctChars; sess.timeline.forEach(function (pt) { agg.timeline.push([offMs + pt[0], offOk + pt[1]]); }); agg.backspaces += sess.backspaces; Object.keys(sess.keyTot).forEach(function (k) { agg.keyTot[k] = (agg.keyTot[k] || 0) + sess.keyTot[k]; }); agg.keys += sess.keys; agg.correctKeys += sess.correctKeys; agg.chars += s.chars; agg.correctChars += s.correctChars; agg.ms += s.ms; agg.errors += sess.errors;
      Object.keys(sess.fingers).forEach(function (f) { var a = agg.fingers[f] || (agg.fingers[f] = { ok: 0, err: 0 }); a.ok += sess.fingers[f].ok; a.err += sess.fingers[f].err; });
      Object.keys(sess.keyErr).forEach(function (k) { agg.keyErr[k] = (agg.keyErr[k] || 0) + sess.keyErr[k]; });
      if (!stream && partIdx < parts.length - 1) { partIdx++; TM.Audio.word(); session = null; setTimeout(newSession, 250); return; }
      finishRun();
    }
    function finishRun() {
      if (done) return; done = true; clearInterval(timer); TM.keyHandler = null; session = null;
      var t = { typed: agg.typed || '', attemptRef: cfg.attempt, keys: agg.keys, correctKeys: agg.correctKeys, ms: agg.ms, chars: agg.chars, correctChars: agg.correctChars, errors: agg.errors };
      t.wpm = TM.Rewards.wpm(t.correctChars, t.ms); t.raw = TM.Rewards.wpm(t.chars, t.ms); t.acc = TM.Rewards.accuracy(t.correctKeys, t.keys);
      var res = { mode: cfg.mode, label: cfg.title, difficulty: cfg.difficulty, wpm: t.wpm, acc: t.acc, chars: t.chars, correctChars: t.correctChars, keys: t.keys, correctKeys: t.correctKeys, ms: t.ms, fingers: agg.fingers,
        keyErr: agg.keyErr, keyTot: agg.keyTot, backspaces: agg.backspaces, timeline: agg.timeline, text: (cfg.text || (cfg.parts || []).join(' ')).slice(0, 3000) };
      if (t.chars === 0) { TM.back(); return; }
      var p = TM.Store.player(), extra = {};
      if (endless) { if (score > p.records.endless) { p.records.endless = score; extra.record = true; } p.records.maxMult = Math.max(p.records.maxMult, maxMult); res.extraXp = Math.round(score / 10); }
      if (cfg.onBeforeRewards) cfg.onBeforeRewards(res, t, extra);
      var out = TM.Rewards.finish(res);
      TM.go('results', { cfg: cfg, t: t, out: out, keyErr: agg.keyErr, fingers: agg.fingers, score: score, mult: maxMult, extra: extra }, { back: true });
    }
    function onKey(k, e) {
      if (done || !session) return;
      if (urdu && k.ch) {
        var c = k.ch;   // Caps Lock must not switch to the Shift layer
        if (e && e.getModifierState && e.getModifierState('CapsLock') && /^[a-z]$/i.test(c)) c = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
        k = { ch: TM.toUrdu(c) };
      }
      $('#r-hint', root) && $('#r-hint', root).remove(); $('#r-box', root).classList.add('focus');
      if (k.back) { if (!st.strict) { session.backspace(k.word); TM.Audio.key(); } return; }
      if (!session.started) { /* timer starts now */ }
      /* before the key is processed: the last character ends the round and submits */
      if (cfg.onFirstKey && !cfg.started) { cfg.started = true; cfg.onFirstKey(); }
      if (!cfg.onFirstKey) TM.Online.beginRun();
      var exp = session.expected(), r = session.key(k.ch); if (!r) return;
      TM.Audio.key(); if (kb) kb.flash(k.ch, r.ok);
      if (!r.ok) { TM.Audio.bad(); wordErr = true; wrongRow++; if (endless) { streak = 0; mult = 1; } } else wrongRow = 0;
      if (fingerMode) fingerFeedback(r);
      if (endless && r.ok && (k.ch === ' ' || session.typed.length === session.text.length)) { wordDone(); }
      else if (endless && k.ch === ' ' && !r.ok) { wordErr = false; wordStart = session.typed.length; }
      if (!done) hud();
    }
    function wordDone() {
      var w = session.text.slice(wordStart, session.typed.length).trim(); wordStart = session.typed.length;
      if (!wordErr && w) { streak++; var step = (TM.content().settings.modes.endless || {}).multiplierStep || 5; mult = Math.min(10, 1 + Math.floor(streak / step)); maxMult = Math.max(maxMult, mult); score += w.length * mult; if (streak % step === 0) { TM.Audio.word(); var c = spans[session.typed.length - 1]; if (c) { var rr = c.getBoundingClientRect(); TM.FX.burst(rr.left, rr.top, ['#fcd34d', '#fff', '#fb923c'], 24); } } }
      wordErr = false;
    }
    function fingerFeedback(r) {
      var w = $('#r-warn', root); if (!w) return;
      var need = TM.fingerFor(r.expected) || 'th', name = TM.FINGERS[need];
      if (r.ok) { w.className = 'warn okk'; w.innerHTML = TM.icon('circle-check') + ' Correct! "' + TM.esc(r.expected === ' ' ? 'Space' : r.expected) + '" belongs to your <b>' + name + '</b>.'; return; }
      var pf = TM.fingerFor(r.ch);
      w.className = 'warn'; w.innerHTML = TM.icon('triangle-exclamation') + ' You pressed "' + TM.esc(r.ch === ' ' ? 'Space' : r.ch) + '"' + (pf && pf !== need ? ' – that key belongs to your ' + TM.FINGERS[pf] : '') +
        '. Use your <b>' + name + '</b> for "' + TM.esc(r.expected === ' ' ? 'Space' : r.expected) + '".';
    }
    function pause() {
      if (!session || done) return; session.pause();
      var b = TM.modal('<h2>' + TM.icon('pause') + ' Paused</h2><p class="muted">The timer is stopped.</p><div class="row"><button class="btn primary" data-close>' + TM.icon('play') + ' Resume</button>' +
        '<button class="btn" id="p-restart">' + TM.icon('rotate-right') + ' Restart</button><button class="btn danger" id="p-quit">' + TM.icon('door-open') + ' Quit</button></div>');
      TM.onModalClose = function () { if (session) session.resume(); };
      b.querySelector('#p-restart').onclick = function () { TM.onModalClose = null; TM.closeModal(); TM.go('run', cfg, { back: true }); };
      b.querySelector('#p-quit').onclick = function () { TM.onModalClose = null; TM.closeModal(); TM.back(); };
    }
    function drawKb() {
      var w = $('#r-kbw', root); w.innerHTML = ''; kb = null;
      if (showKb) { kb = new TM.Keyboard(w, { legend: fingerMode, onKey: onKey, urdu: urdu }); if (session) kb.highlight(session.expected()); }
    }
    $('#r-back', root).onclick = function () { TM.back(); };
    $('#r-restart', root).onclick = function () { TM.go('run', cfg, { back: true }); };
    if ($('#r-finish', root)) $('#r-finish', root).onclick = function () { if (session && session.started) session.finish(); else TM.back(); };
    $('#r-kb', root).onclick = function () { showKb = !showKb; this.innerHTML = TM.icon('keyboard') + ' ' + (showKb ? 'Hide' : 'Show') + ' keyboard'; drawKb(); };
    cfg.started = false; cfg.attempt = null; TM.keyHandler = onKey; TM.escHandler = pause; TM.currentRun = { pause: function () { if (session) session.pause(); } };
    newSession(); drawKb(); timer = setInterval(tick, 200);
    return { cleanup: function () { clearInterval(timer); TM.currentRun = null; TM.escHandler = null; }, photo: cfg.photo, noReturn: true };
  });

  /* ---------- results ---------- */
  TM.register('results', function (root, d) {
    var cfg = d.cfg, t = d.t, out = d.out || {}, p = TM.Store.player(), lv = TM.Rewards.levelInfo(p.xp), extraHtml = '';
    if (cfg.onResults) extraHtml = cfg.onResults(d) || '';
    var worst = Object.keys(d.keyErr || {}).sort(function (a, b) { return d.keyErr[b] - d.keyErr[a]; }).slice(0, 6);
    var fingerRows = Object.keys(d.fingers || {}).map(function (f) { var s = d.fingers[f], tot = s.ok + s.err; return '<div class="fb"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:' + TM.FINGER_COLORS[f] + '"></i> ' + TM.FINGERS[f] + '</span><div class="bar"><i style="width:' + (tot ? s.ok / tot * 100 : 0) + '%"></i></div><b>' + (tot ? Math.round(s.ok / tot * 100) : 0) + '%</b></div>'; }).join('');
    root.innerHTML = '<div class="head"><h2>' + TM.icon('trophy') + ' ' + TM.esc(cfg.title) + ' – Results</h2></div>' + extraHtml +
      '<div class="result-big"><div class="stat"><small>Words per minute</small><b>' + Math.round(t.wpm) + '</b>' + (out.newBest ? ' <span class="badge">' + TM.icon('star') + ' New best</span>' : '') + '</div>' +
      '<div class="stat acc"><small>Accuracy</small><b>' + TM.round(t.acc, 1) + '%</b></div><div class="stat"><small>Time</small><b>' + TM.fmtTime(t.ms) + '</b></div></div>' +
      '<div class="hud" style="margin-top:14px">' + s2('Raw WPM', Math.round(t.raw)) + s2('Characters', t.chars) + s2('Correct', t.correctChars, 'good') + s2('Mistakes', t.errors, 'bad') + s2('Keystrokes', t.keys) +
      (cfg.mode === 'endless' ? s2('Score (best x' + d.mult + ')', d.score) : s2('Level', lv.level)) + '</div>' +
      '<div class="reward">' + (out.valid === false ? '<span class="chip">' + TM.icon('circle-info') + ' Too short for rewards</span>' : '') +
      '<span class="chip">' + TM.emoji('2b50') + ' +' + (out.xp || 0) + ' XP</span><span class="chip">' + TM.emoji('1fa99') + ' +' + (out.coins || 0) + ' coins</span>' +
      (out.bonuses || []).map(function (b) { return '<span class="chip">' + TM.emoji('1f381') + ' ' + TM.esc(b.label) + ' +' + b.coins + '</span>'; }).join('') +
      (d.extra && d.extra.record ? '<span class="chip">' + TM.emoji('1f3c6') + ' New Endless record!</span>' : '') + '</div>' +
      '<div class="grid g2"><div class="panel"><h2>' + TM.icon('keyboard') + ' Keys to practise</h2>' + (worst.length ? '<div class="row">' + worst.map(function (k) { return '<span class="chip"><b>' + TM.esc(k === ' ' ? 'Space' : k) + '</b> ×' + d.keyErr[k] + '</span>'; }).join('') + '</div>' : '<p class="muted">No mistakes – brilliant!</p>') +
      '<p class="small muted">WPM = (correct characters ÷ 5) ÷ minutes. Accuracy = correct keystrokes ÷ all keystrokes.</p></div>' +
      '<div class="panel fbars"><h2>' + TM.icon('hand') + ' Finger accuracy (keys each finger should press)</h2>' + (fingerRows || '<p class="muted">No data.</p>') + '</div></div>' +
      '<div class="row" style="margin-top:18px"><button class="btn primary big" id="rs-again">' + TM.icon('rotate-right') + ' Play again <small style="opacity:.7">(Enter)</small></button>' + (cfg.next ? '<button class="btn big" id="rs-next">' + TM.icon('chevron-right') + ' Next</button>' : '') +
      '<button class="btn big" id="rs-menu">' + TM.icon('house') + ' Menu</button></div>';
    function s2(l, v, c) { return '<div class="stat ' + (c || '') + '"><small>' + l + '</small><b>' + v + '</b></div>'; }
    $('#rs-again', root).onclick = function () { TM.go('run', cfg.fresh ? cfg.fresh() : cfg, { back: true }); };
    $('#rs-menu', root).onclick = function () { TM.go(cfg.backTo || 'modes'); };
    if (cfg.next) $('#rs-next', root).onclick = cfg.next;
    if (cfg.afterResults) cfg.afterResults(root, d);
    TM.Audio[t.acc >= 90 ? 'level' : 'good'](); if (t.acc >= 95 && t.chars >= 40) TM.FX.confetti();
    TM.celebrate(out);
    var ready = Date.now() + 600; TM.enterHandler = function () { if (Date.now() > ready) $('#rs-again', root).click(); };   // Enter = play again (Space is ignored so late keystrokes don't restart)
    return { photo: cfg.photo, noReturn: true };
  });
})(window.TM);
