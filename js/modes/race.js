/* MODE 3 – Typing Racing. Your car moves as you type correctly; speed = your live WPM.
   Rivals are clearly labelled: a computer "pace car" (speed set by the admin) and the ghost of your own best race.
   Real people race in MODE 10 (Multiplayer). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, $$ = TM.$$, I = TM.icon, E = TM.emoji, esc = TM.esc;
  var LEN = { short: ['sentences', 'easy', 1], medium: ['sentences', 'medium', 2], long: ['paragraphs', 'medium', 1] };

  TM.register('raceSetup', function (root) {
    var c = TM.content(), p = TM.Store.player(), sel = { track: c.tracks[0].id, car: p.equip.car, len: 'medium' };
    root.innerHTML = '<div class="head"><button class="btn sm back" data-back>' + I('arrow-left') + ' Back</button><h2>' + I('flag-checkered') + ' Typing Racing</h2><p>Pick a track, a car and the race length. Every correct key pushes your car forward.</p></div>' +
      '<h2>' + I('image') + ' Track</h2><div class="modes" id="rs-tracks">' + c.tracks.map(function (t) { return '<button class="mode" data-t="' + t.id + '" style="min-height:140px"><img class="ph" src="' + t.img + '" alt=""><span class="ov"></span><span class="in" style="min-height:140px"><span class="t">' + I('road') + esc(t.name) + '</span></span></button>'; }).join('') + '</div>' +
      '<h2 style="margin-top:20px">' + I('car') + ' Car</h2><div class="row" id="rs-cars">' + c.cars.map(function (k) { var own = p.unlocks.cars.indexOf(k.id) >= 0; return '<button class="btn" data-c="' + k.id + '"' + (own ? '' : ' disabled title="Unlock in Rewards & Shop"') + '>' + E(k.emoji) + ' ' + esc(k.name) + (own ? '' : ' ' + I('lock')) + '</button>'; }).join('') + '</div>' +
      '<h2 style="margin-top:20px">' + I('route') + ' Length</h2><div class="seg" id="rs-len"><button data-l="short">Short</button><button data-l="medium" class="on">Medium</button><button data-l="long">Long</button></div>' +
      '<div style="margin-top:22px"><button class="btn primary big" id="rs-go">' + I('flag-checkered') + ' Start race</button></div>';
    function mark() { $$('[data-t]', root).forEach(function (b) { b.style.borderColor = b.getAttribute('data-t') === sel.track ? 'var(--accent)' : ''; b.style.boxShadow = b.getAttribute('data-t') === sel.track ? 'var(--glow)' : ''; });
      $$('[data-c]', root).forEach(function (b) { b.classList.toggle('primary', b.getAttribute('data-c') === sel.car); }); }
    $$('[data-t]', root).forEach(function (b) { b.onclick = function () { sel.track = b.getAttribute('data-t'); mark(); }; });
    $$('[data-c]', root).forEach(function (b) { b.onclick = function () { sel.car = b.getAttribute('data-c'); try { TM.Rewards.equip('cars', sel.car); } catch (e) { /* not owned */ } mark(); }; });
    $$('#rs-len button', root).forEach(function (b) { b.onclick = function () { $$('#rs-len button', root).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); sel.len = b.getAttribute('data-l'); }; });
    $('[data-back]', root).onclick = function () { TM.back(); }; $('#rs-go', root).onclick = function () { TM.go('race', sel); }; mark();
  });

  TM.register('race', function (root, sel) {
    var c = TM.content(), p = TM.Store.player(), track = c.tracks.filter(function (t) { return t.id === sel.track; })[0] || c.tracks[0];
    var car = c.cars.filter(function (k) { return k.id === sel.car; })[0] || c.cars[0], L = LEN[sel.len] || LEN.medium, src = c[L[0]][L[1]];
    var text = TM.shuffle(src).slice(0, L[2]).join(' '), pace = (c.settings.modes.race || {}).paceWpm || 35, ghost = p.bests.race || 0;
    var rivals = [{ name: 'Pace car · ' + pace + ' WPM (computer)', wpm: pace, emoji: '1f695', pos: 0, done: 0 }];
    if (ghost) rivals.push({ name: 'Your ghost · best ' + ghost + ' WPM', wpm: ghost, emoji: car.emoji, pos: 0, ghost: true, done: 0 });
    root.innerHTML = '<div class="head"><button class="btn sm back" id="rc-back">' + I('arrow-left') + ' Back</button><h2>' + I('flag-checkered') + ' ' + esc(track.name) + '</h2><span style="flex:1"></span><span class="chip">' + E(car.emoji) + ' ' + esc(car.name) + '</span></div>' +
      '<div class="stage"><canvas id="rc-cv"></canvas><div class="overlay hidden" id="rc-ov"></div></div>' +
      '<div class="hud" style="margin-top:14px"><div class="stat"><small>Speed</small><b id="rc-wpm">0</b> <small style="display:inline">WPM</small></div><div class="stat acc"><small>Accuracy</small><b id="rc-acc">100%</b></div>' +
      '<div class="stat"><small>Position</small><b id="rc-pos">–</b></div><div class="stat"><small>Time</small><b id="rc-time">0:00</b></div><div class="stat good"><small>Progress</small><b id="rc-prog">0%</b></div><div class="stat bad"><small>Mistakes</small><b id="rc-err">0</b></div></div>' +
      '<div class="typebox"><div class="text" id="rc-text" style="--fs:24px"></div></div><p class="small muted">Track photo: ' + esc(track.name) + ' · Car: Twemoji (CC BY 4.0)</p>';
    var cv = $('#rc-cv', root), x = cv.getContext('2d'), W = 0, H = 0, raf = 0, state = 'count', countStart = performance.now(), goAt = 0, me = 0, finished = false, lastBeep = 4, scroll = 0, boost = 0;
    var bg = new Image(); bg.src = track.img; var imgs = {}; [car.emoji].concat(rivals.map(function (r) { return r.emoji; })).forEach(function (e) { var im = new Image(); im.src = 'assets/icons/twemoji/' + e + '.svg'; imgs[e] = im; });
    var session = new TM.TypingSession({ text: text, strict: TM.settings().strict, onChange: paintText, onFinish: playerDone }), spans = [], textEl = $('#rc-text', root);
    text.split('').forEach(function (ch) { var s = document.createElement('span'); s.textContent = ch; textEl.appendChild(s); spans.push(s); }); var lastN = 0;
    function paintText() { var n = session.typed.length; for (var i = Math.max(0, Math.min(lastN, n) - 1); i <= Math.min(spans.length - 1, Math.max(lastN, n) + 1); i++) { var t = session.typed[i]; spans[i].className = (t ? (t.ok ? 'ok' : 'no') : '') + (i === n && !session.finished ? ' cur' : ''); } lastN = n;
      var cur = spans[n]; if (cur) { var lh = 38, want = Math.max(0, cur.offsetTop - textEl.offsetTop - lh); textEl.scrollTop = want; } }
    function size() { var r = cv.parentNode.getBoundingClientRect(); W = r.width; H = Math.max(260, Math.min(380, W * 0.36)); cv.width = W * devicePixelRatio; cv.height = H * devicePixelRatio; cv.style.height = H + 'px'; x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
    size(); addEventListener('resize', size);
    var lanes = 1 + rivals.length, roadTop = H * 0.42;
    function draw(now) {
      roadTop = H * 0.4; var roadH = H - roadTop, laneH = roadH / lanes, startX = 70, endX = W - 70;
      // scrolling photo backdrop (two copies)
      if (bg.complete && bg.naturalWidth) { var s = roadTop / (bg.naturalHeight * 0.62), bw = bg.naturalWidth * s, off = -(scroll % bw); for (var k = 0; k < Math.ceil(W / bw) + 1; k++) x.drawImage(bg, 0, 0, bg.naturalWidth, bg.naturalHeight * 0.62, off + k * bw, 0, bw, roadTop); }
      else { x.fillStyle = '#123'; x.fillRect(0, 0, W, roadTop); }
      var sky = x.createLinearGradient(0, 0, 0, roadTop); sky.addColorStop(0, 'rgba(5,8,25,.25)'); sky.addColorStop(1, 'rgba(5,8,25,.55)'); x.fillStyle = sky; x.fillRect(0, 0, W, roadTop);
      // road
      x.fillStyle = '#1b1f2e'; x.fillRect(0, roadTop, W, roadH); x.fillStyle = '#e5e7eb'; x.fillRect(0, roadTop, W, 4); x.fillRect(0, H - 4, W, 4);
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.setLineDash([26, 22]); x.lineDashOffset = scroll * 2; x.lineWidth = 3;
      for (var l = 1; l < lanes; l++) { x.beginPath(); x.moveTo(0, roadTop + l * laneH); x.lineTo(W, roadTop + l * laneH); x.stroke(); } x.setLineDash([]);
      // start + finish
      x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(startX + 30, roadTop, 4, roadH);
      for (var yy = 0; yy < roadH; yy += 12) for (var xx = 0; xx < 3; xx++) { x.fillStyle = (Math.floor(yy / 12) + xx) % 2 ? '#fff' : '#111'; x.fillRect(endX + xx * 8, roadTop + yy, 8, 12); }
      // cars
      var all = [{ name: TM.Store.player().name + ' (you)', pos: me, emoji: car.emoji, you: true }].concat(rivals);
      all.forEach(function (r, i) {
        var cx = startX + (endX - startX - 30) * Math.min(1, r.pos), cy = roadTop + i * laneH + laneH / 2, im = imgs[r.emoji], sz = Math.min(64, laneH * 0.9);
        x.save(); x.globalAlpha = r.ghost ? 0.45 : 1; x.translate(cx, cy); x.scale(-1, 1);
        if (r.you && boost > 0) { x.fillStyle = 'rgba(63,210,255,' + (0.25 * boost) + ')'; x.fillRect(sz / 2, -sz / 6, 60 * boost, sz / 3); }
        if (im && im.complete) x.drawImage(im, -sz / 2, -sz / 2, sz, sz); x.restore();
        x.font = '600 12px Inter'; x.fillStyle = r.you ? '#3fd2ff' : 'rgba(255,255,255,.75)'; x.fillText(r.name, 8, cy - laneH / 2 + 14);
      });
      // countdown lights
      if (state === 'count') {
        var t = (now - countStart) / 1000, n = 3 - Math.floor(t); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, W, H);
        for (var q = 0; q < 3; q++) { x.beginPath(); x.arc(W / 2 - 70 + q * 70, H / 2 - 20, 24, 0, 7); x.fillStyle = q < 3 - n ? '#ef4444' : '#3b0d0d'; x.shadowColor = '#ef4444'; x.shadowBlur = q < 3 - n ? 25 : 0; x.fill(); } x.shadowBlur = 0;
        x.font = '900 54px Orbitron'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(n > 0 ? n : 'GO!', W / 2, H / 2 + 60); x.textAlign = 'left';
        if (n !== lastBeep) { lastBeep = n; TM.Audio.beep(n <= 0); }
        if (t >= 3) { state = 'race'; goAt = performance.now(); TM.keyHandler = onKey; }
      }
    }
    function loop(now) {
      if (state === 'race') {
        var el = (now - goAt) / 1000;
        rivals.forEach(function (r) { if (!r.done) { r.pos = Math.min(1, el * r.wpm * 5 / 60 / text.length); if (r.pos >= 1) r.done = now; } });
        var target = session.correctChars() / text.length; me += (target - me) * 0.2; boost = Math.max(0, boost - 0.02);
        var sp = TM.Rewards.wpm(session.correctChars(), session.elapsed() || 1); scroll += 0.5 + sp / 25;
        hud(now);
      }
      draw(now); if (state !== 'done') raf = requestAnimationFrame(loop);
    }
    function place() { var ahead = rivals.filter(function (r) { return r.done || r.pos > me; }).length; return ahead + 1; }
    function hud() { var s = session.stats(); $('#rc-wpm', root).textContent = Math.round(s.wpm); $('#rc-acc', root).textContent = TM.round(s.acc, 1) + '%'; $('#rc-time', root).textContent = TM.fmtTime(s.ms);
      $('#rc-prog', root).textContent = Math.round(s.progress * 100) + '%'; $('#rc-err', root).textContent = s.errors; $('#rc-pos', root).textContent = place() + ' / ' + (rivals.length + 1); }
    function onKey(k) {
      if (state !== 'race' || finished) return;
      if (k.back) { session.backspace(k.word); return; }
      TM.Online.beginRun(); var r = session.key(k.ch); if (!r) return; TM.Audio.key(); if (r.ok) { boost = Math.min(1, boost + 0.15); } else TM.Audio.bad();
    }
    function playerDone() {
      finished = true; me = 1; var pl = place(), s = session.stats(); state = 'done'; TM.keyHandler = null; draw(performance.now()); hud();
      var win = pl === 1; if (win) p.records.raceWins += 1;
      var out = TM.Rewards.finish({ mode: 'race', label: 'Typing Racing', difficulty: 'intermediate', wpm: s.wpm, acc: s.acc, chars: s.chars, correctChars: s.correctChars, keys: session.keys, correctKeys: session.correctKeys, ms: s.ms, fingers: session.fingers, extraCoins: win ? 20 : 0, extraLabel: 'Race win' });
      var ov = $('#rc-ov', root); ov.classList.remove('hidden');
      ov.innerHTML = '<div class="panel" style="min-width:300px"><h2 style="justify-content:center;font-size:26px">' + E(win ? '1f3c1' : pl === 2 ? '1f948' : '1f949') + ' ' + (win ? 'You win!' : 'Finished ' + pl + (pl === 2 ? 'nd' : 'rd')) + '</h2>' +
        '<div class="hud" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><small>WPM</small><b>' + Math.round(s.wpm) + '</b></div><div class="stat"><small>Accuracy</small><b>' + TM.round(s.acc, 1) + '%</b></div><div class="stat"><small>Time</small><b>' + TM.fmtTime(s.ms) + '</b></div></div>' +
        '<div class="reward" style="justify-content:center"><span class="chip">' + E('2b50') + ' +' + (out ? out.xp : 0) + ' XP</span><span class="chip">' + E('1fa99') + ' +' + (out ? out.coins : 0) + ' coins</span>' + (out && out.newBest ? '<span class="chip">' + E('1f3c6') + ' New best – your ghost got faster!</span>' : '') + '</div>' +
        '<div class="row" style="justify-content:center"><button class="btn primary" id="rc-again">' + I('rotate-right') + ' Race again</button><button class="btn" id="rc-menu">' + I('house') + ' Menu</button></div></div>';
      $('#rc-again', root).onclick = function () { TM.go('race', sel, { back: true }); }; $('#rc-menu', root).onclick = function () { TM.go('modes'); };
      if (win) TM.FX.confetti(); TM.Audio[win ? 'level' : 'good'](); TM.celebrate(out);
    }
    $('#rc-back', root).onclick = function () { TM.back(); };
    TM.escHandler = function () { if (state === 'race') { TM.confirm('Leave this race? Your progress will be lost.', function () { TM.back(); }); } else TM.back(); };
    paintText(); raf = requestAnimationFrame(loop);
    return { cleanup: function () { state = 'done'; cancelAnimationFrame(raf); removeEventListener('resize', size); TM.escHandler = null; }, photo: track.img, noReturn: true };
  });
})(window.TM);
