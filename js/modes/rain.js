/* MODE 2 – Word Rain. Words fall from space; type a word to destroy it. Missed words cost a life.
   Special words: gold (+1 life), ice (freezes the rain for 3 s), bomb (clears the screen). Speed grows with your level. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, I = TM.icon;
  TM.register('rain', function (root, prm) {
    var cfg = TM.content().settings.modes.rain || {}, level = prm.level || 'beginner', diff = TM.content().settings.difficulty[level] || 1;
    root.innerHTML = '<div class="head"><button class="btn sm back" id="w-back">' + I('arrow-left') + ' Back</button><h2>' + I('cloud-rain') + ' Word Rain</h2><span style="flex:1"></span>' +
      '<span class="chip">Level <b id="w-lvl">1</b></span><span class="chip">Score <b id="w-score">0</b></span><span class="chip mult" id="w-combo">x1</span><span class="chip hearts" id="w-lives"></span></div>' +
      '<div class="stage" id="w-stage"><canvas id="w-cv"></canvas><div class="overlay" id="w-ov"><div><h2 style="justify-content:center;font-size:26px">' + I('cloud-rain') + ' Word Rain</h2>' +
      '<p>Type the falling words before they reach Earth. Space or Enter clears your input.<br>' + TM.emoji('2b50') + ' gold = +1 life &nbsp; ' + TM.emoji('1f9ca') + ' ice = freeze &nbsp; ' + TM.emoji('1f4a3') + ' bomb = clear all</p>' +
      '<button class="btn primary big" id="w-start">' + I('play') + ' Start</button><p class="small muted">Background: Milky Way and NASA “Earth at night” photos.</p></div></div></div>' +
      '<div class="rain-input"><div class="typed" id="w-typed"></div><div class="stat"><small>WPM</small><b id="w-wpm">0</b></div><div class="stat acc"><small>Accuracy</small><b id="w-acc">100%</b></div></div>';
    var cv = $('#w-cv', root), x = cv.getContext('2d'), W = 0, H = 0, words = [], typed = '', lives = cfg.lives || 5, score = 0, combo = 0, lvl = 1, destroyed = 0;
    var keyAt = null, running = false, over = false, last = 0, spawnT = 0, freezeT = 0, t0 = 0, playMs = 0, keys = 0, okKeys = 0, letters = 0, raf = 0, shake = 0, flash = 0, paused = false;
    var bg = new Image(); bg.src = 'assets/img/space-milkyway.jpg'; var earth = new Image(); earth.src = 'assets/img/earth-night.jpg';
    function size() { var r = cv.parentNode.getBoundingClientRect(); W = r.width; H = Math.max(320, Math.min(560, W * 0.52)); cv.width = W * devicePixelRatio; cv.height = H * devicePixelRatio; cv.style.height = H + 'px'; x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
    size(); addEventListener('resize', size);
    function hearts() { $('#w-lives', root).innerHTML = '❤'.repeat(Math.max(0, lives)) + '<span style="opacity:.25">' + '❤'.repeat(Math.max(0, (cfg.lives || 5) - lives)) + '</span>'; }
    function pool() { var w = TM.content().words; return lvl < 4 ? (level === 'advanced' ? w.intermediate : w.beginner) : lvl < 8 ? (level === 'beginner' ? w.beginner.concat(w.intermediate) : w.intermediate) : w.intermediate.concat(w.advanced); }
    function spawn() {
      var text = TM.pick(pool()), r = Math.random(), type = r < 0.06 ? 'gold' : r < 0.1 ? 'ice' : r < 0.13 && lvl > 2 ? 'bomb' : 'n';
      if (words.some(function (w) { return w.text === text; })) return;
      x.font = '700 20px JetBrains Mono'; var tw = x.measureText(text).width + 28;
      words.push({ text: text, x: 10 + Math.random() * (W - tw - 20), y: -30, w: tw, v: (22 + lvl * 4.5) * diff * (cfg.speed || 1) * (0.8 + Math.random() * 0.4), type: type });
    }
    function draw(dt) {
      x.save(); if (shake > 0) { x.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.9; if (shake < 0.5) shake = 0; }
      // photo background (cover) with slow drift
      if (bg.complete && bg.naturalWidth) { var s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight) * 1.15, oy = ((performance.now() / 120) % 40); x.globalAlpha = 0.9; x.drawImage(bg, (W - bg.naturalWidth * s) / 2, (H - bg.naturalHeight * s) / 2 - 20 + oy, bg.naturalWidth * s, bg.naturalHeight * s); x.globalAlpha = 1; }
      else { x.fillStyle = '#050816'; x.fillRect(0, 0, W, H); }
      x.fillStyle = 'rgba(5,8,25,.35)'; x.fillRect(0, 0, W, H);
      // Earth at the bottom
      if (earth.complete && earth.naturalWidth) { x.save(); x.beginPath(); x.ellipse(W / 2, H + W * 0.55, W * 0.9, W * 0.62, 0, 0, 7); x.clip(); x.drawImage(earth, 0, 0, earth.naturalWidth, earth.naturalHeight, -W * 0.2, H - 70, W * 1.4, W * 0.7); x.restore();
        x.strokeStyle = 'rgba(63,210,255,.7)'; x.lineWidth = 3; x.shadowColor = '#3fd2ff'; x.shadowBlur = 18; x.beginPath(); x.ellipse(W / 2, H + W * 0.55, W * 0.9, W * 0.62, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); x.shadowBlur = 0; }
      if (flash > 0) { x.fillStyle = 'rgba(251,113,133,' + flash + ')'; x.fillRect(0, 0, W, H); flash -= dt * 1.5; }
      if (freezeT > 0) { x.fillStyle = 'rgba(147,197,253,.12)'; x.fillRect(0, 0, W, H); }
      var target = typed ? words.filter(function (w) { return w.text.indexOf(typed) === 0; }).sort(function (a, b) { return b.y - a.y; })[0] : null;
      words.forEach(function (w) {
        var col = w.type === 'gold' ? '#fcd34d' : w.type === 'ice' ? '#93c5fd' : w.type === 'bomb' ? '#fb7185' : '#3fd2ff';
        x.font = '700 20px JetBrains Mono'; x.fillStyle = 'rgba(10,15,40,.85)'; x.strokeStyle = col; x.lineWidth = w === target ? 3 : 1.5; x.shadowColor = col; x.shadowBlur = w === target ? 20 : 8;
        rr(w.x, w.y - 18, w.w, 34, 12); x.fill(); x.stroke(); x.shadowBlur = 0;
        var tx = w.x + 14, m = w === target ? typed.length : 0;
        if (w.type !== 'n') { x.font = '16px "Noto Color Emoji", "Segoe UI Emoji"'; x.fillText(w.type === 'gold' ? '⭐' : w.type === 'ice' ? '🧊' : '💣', w.x + w.w - 4, w.y + 6); x.font = '700 20px JetBrains Mono'; }
        x.fillStyle = col; x.fillText(w.text.slice(0, m), tx, w.y + 6); x.fillStyle = '#fff'; x.fillText(w.text.slice(m), tx + x.measureText(w.text.slice(0, m)).width, w.y + 6);
        // trail
        x.fillStyle = col.replace(')', ',.15)').replace('rgb', 'rgba'); x.globalAlpha = 0.18; x.fillRect(w.x + w.w / 2 - 1, w.y - 60, 2, 40); x.globalAlpha = 1;
      });
      x.restore();
    }
    function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function loop(ts) {
      if (!running) return; var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
      if (!paused) {
        playMs += dt * 1000; if (freezeT > 0) freezeT -= dt;
        spawnT -= dt; var interval = Math.max(0.55, (cfg.spawn || 1.6) - lvl * 0.09) / diff; if (spawnT <= 0) { spawn(); spawnT = interval; }
        if (freezeT <= 0) words.forEach(function (w) { w.y += w.v * dt; });
        var ground = H - 46;
        for (var i = words.length - 1; i >= 0; i--) if (words[i].y > ground) { var lost = words.splice(i, 1)[0]; if (lost.type !== 'bomb') { lives--; combo = 0; shake = 14; flash = 0.35; TM.Audio.bad(); hearts(); if (typed && lost.text.indexOf(typed) === 0) setTyped(''); } }
        if (lives <= 0) return end();
      }
      draw(dt); hud(); raf = requestAnimationFrame(loop);
    }
    function hud() {
      $('#w-score', root).textContent = score; $('#w-lvl', root).textContent = lvl; $('#w-combo', root).textContent = 'x' + (1 + Math.floor(combo / 5));
      $('#w-wpm', root).textContent = Math.round(TM.Rewards.wpm(letters, playMs)); $('#w-acc', root).textContent = TM.round(TM.Rewards.accuracy(okKeys, keys), 1) + '%';
    }
    function setTyped(v) { typed = v; var el = $('#w-typed', root); el.textContent = typed; el.style.borderColor = ''; }
    function kill(w) {
      var i = words.indexOf(w); words.splice(i, 1); destroyed++; combo++; letters += w.text.length + 1;
      score += w.text.length * 10 * (1 + Math.floor(combo / 5)) * (w.type === 'gold' ? 2 : 1); lvl = 1 + Math.floor(destroyed / 10);
      var r = cv.getBoundingClientRect(); TM.FX.burst(r.left + w.x + w.w / 2, r.top + w.y, w.type === 'gold' ? ['#fcd34d', '#fff'] : ['#3fd2ff', '#8b5cf6', '#fff'], 26); TM.Audio.word();
      if (w.type === 'gold') { lives = Math.min((cfg.lives || 5) + 2, lives + 1); hearts(); }
      if (w.type === 'ice') freezeT = 3;
      if (w.type === 'bomb') { words.slice().forEach(function (o) { TM.FX.burst(r.left + o.x + o.w / 2, r.top + o.y, ['#fb7185', '#fbbf24'], 10); score += o.text.length * 5; destroyed++; }); words = []; shake = 10; }
      setTyped('');
    }
    function onKey(k) {
      if (!running || paused) return;
      if (k.back) { setTyped(typed.slice(0, -1)); return; }
      if (k.ch === ' ' || k.ch === '\n') { if (typed) { keys++; combo = 0; setTyped(''); TM.Audio.bad(); } return; }
      if (keyAt === null) { keyAt = playMs; TM.Online.beginRun(); }
      keys++; var next = typed + k.ch, any = words.some(function (w) { return w.text.indexOf(next) === 0; });
      if (!any) { combo = 0; TM.Audio.bad(); var el = $('#w-typed', root); el.style.borderColor = 'var(--bad)'; el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200); return; }
      okKeys++; TM.Audio.key(); setTyped(next);
      var done = words.filter(function (w) { return w.text === typed; }).sort(function (a, b) { return b.y - a.y; })[0]; if (done) kill(done);
    }
    function start() { $('#w-ov', root).classList.add('hidden'); running = true; over = false; keyAt = null; TM.Online.resetRun(); t0 = performance.now(); last = 0; hearts(); TM.keyHandler = onKey; raf = requestAnimationFrame(loop); }
    function end() {
      running = false; over = true; cancelAnimationFrame(raf); TM.keyHandler = null; TM.Audio.lose(); draw(0);
      var p = TM.Store.player(), rec = score > p.records.rainBest; if (rec) p.records.rainBest = score; p.records.rainWords = Math.max(p.records.rainWords, destroyed);
      var out = TM.Rewards.finish({ mode: 'rain', label: 'Word Rain', difficulty: level, wpm: TM.Rewards.wpm(letters, playMs), acc: TM.Rewards.accuracy(okKeys, keys), chars: Math.max(letters, keys), correctChars: letters, keys: keys, correctKeys: okKeys, ms: playMs, serverMs: playMs - (keyAt || 0), extraXp: Math.round(score / 20) });
      var ov = $('#w-ov', root); ov.classList.remove('hidden');
      ov.innerHTML = '<div class="panel" style="min-width:300px"><h2 style="justify-content:center;font-size:24px">' + TM.emoji(rec ? '1f3c6' : '1f30d') + ' ' + (rec ? 'New record!' : 'Game over') + '</h2>' +
        '<div class="hud" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><small>Score</small><b>' + score + '</b></div><div class="stat"><small>Words</small><b>' + destroyed + '</b></div><div class="stat"><small>Level</small><b>' + lvl + '</b></div>' +
        '<div class="stat"><small>WPM</small><b>' + (out ? out.wpm : 0) + '</b></div><div class="stat"><small>Accuracy</small><b>' + (out ? out.acc : 0) + '%</b></div><div class="stat"><small>Best</small><b>' + p.records.rainBest + '</b></div></div>' +
        '<div class="reward" style="justify-content:center"><span class="chip">' + TM.emoji('2b50') + ' +' + (out ? out.xp : 0) + ' XP</span><span class="chip">' + TM.emoji('1fa99') + ' +' + (out ? out.coins : 0) + ' coins</span></div>' +
        '<div class="row" style="justify-content:center"><button class="btn primary" id="w-again">' + I('rotate-right') + ' Play again</button><button class="btn" id="w-menu">' + I('house') + ' Menu</button></div></div>';
      $('#w-again', root).onclick = function () { TM.go('rain', prm, { back: true }); }; $('#w-menu', root).onclick = function () { TM.go('modes'); };
      TM.celebrate(out);
    }
    function pause() {
      if (!running) return TM.back(); paused = true;
      var b = TM.modal('<h2>' + I('pause') + ' Paused</h2><div class="row"><button class="btn primary" data-close>' + I('play') + ' Resume</button><button class="btn danger" id="wp-q">' + I('door-open') + ' Quit</button></div>');
      TM.onModalClose = function () { paused = false; last = 0; };
      b.querySelector('#wp-q').onclick = function () { TM.onModalClose = null; TM.closeModal(); running = false; TM.back(); };
    }
    TM._rain = { words: function () { return words.map(function (w) { return w.text; }); }, lives: function () { return lives; }, running: function () { return running; } };   // read-only hook for automated tests
    $('#w-start', root).onclick = start; $('#w-back', root).onclick = function () { running = false; TM.back(); };
    TM.escHandler = pause; TM.keyHandler = function (k) { if (k.ch === ' ' && !running && !over) start(); };
    hearts(); bg.onload = function () { if (!running) draw(0); }; setTimeout(function () { draw(0); }, 50);
    return { cleanup: function () { running = false; cancelAnimationFrame(raf); removeEventListener('resize', size); TM.escHandler = null; }, photo: 'assets/img/space-milkyway.jpg', noReturn: false };
  });
})(window.TM);
