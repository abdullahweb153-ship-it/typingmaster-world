/* Sound effects + background music (generated live with the Web Audio API – no audio files needed)
   and particle effects (one full-screen canvas). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var ctx = null, master = null, sfxGain = null, musicGain = null, musicTimer = null, musicStep = 0;
  function ac() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ctx = new C(); master = ctx.createGain(); master.connect(ctx.destination);
      sfxGain = ctx.createGain(); sfxGain.connect(master); musicGain = ctx.createGain(); musicGain.connect(master); TM.Audio.apply();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, when, dest) {
    var c = ac(); if (!c) return; var t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dest || sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, hp) {
    var c = ac(); if (!c) return; var n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = hp || 2000; g.gain.value = vol || 0.3;
    s.buffer = b; s.connect(f); f.connect(g); g.connect(sfxGain); s.start();
  }
  var on = function () { var s = TM.settings(); return !s.muted && s.sfx > 0; };
  TM.Audio = {
    unlock: function () { ac(); },
    apply: function () {
      if (!ctx) return; var s = TM.settings();
      master.gain.value = s.muted ? 0 : 1; sfxGain.gain.value = s.sfx; musicGain.gain.value = s.music * 0.6;
      if (s.musicOn && !s.muted) this.musicStart(); else this.musicStop();
    },
    key: function () {
      if (!on()) return; var k = TM.settings().keySound;
      if (k === 'off') return; if (k === 'typewriter') { noise(0.05, 0.5, 1200); tone(1800, 0.03, 'square', 0.03); } else if (k === 'soft') tone(600, 0.04, 'sine', 0.08); else noise(0.035, 0.35, 2600);
    },
    good: function () { if (on()) tone(880, 0.08, 'triangle', 0.08); },
    bad: function () { if (on()) { tone(160, 0.16, 'sawtooth', 0.12); tone(120, 0.18, 'square', 0.05, 0.02); } },
    word: function () { if (on()) { tone(660, 0.07, 'triangle', 0.1); tone(990, 0.09, 'triangle', 0.08, 0.05); } },
    beep: function (hi) { if (on()) tone(hi ? 1046 : 523, hi ? 0.45 : 0.18, 'square', 0.09); },
    level: function () { if (on()) [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.25, 'triangle', 0.12, i * 0.09); }); },
    achievement: function () { if (on()) [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.4, 'sine', 0.12, i * 0.07); }); },
    lose: function () { if (on()) [392, 330, 262].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.1, i * 0.15); }); },
    musicStart: function () {
      if (musicTimer || !ac()) return;
      var chords = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [196, 247, 330]], bass = [110, 98, 87, 98];
      musicTimer = setInterval(function () {
        var i = Math.floor(musicStep / 8) % 4, st = musicStep % 8;
        if (st === 0) chords[i].forEach(function (f) { tone(f, 2.2, 'sine', 0.05, 0, musicGain); });
        if (st % 2 === 0) tone(bass[i], 0.35, 'triangle', 0.09, 0, musicGain);
        if (st === 3 || st === 7) tone(chords[i][2] * 2, 0.15, 'sine', 0.03, 0, musicGain);
        musicStep++;
      }, 300);
    },
    musicStop: function () { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
  };

  /* ---------- particles ---------- */
  var cv = null, cx = null, parts = [], raf = 0;
  function ensure() {
    if (cv) return; cv = document.createElement('canvas'); cv.className = 'fx-canvas'; document.body.appendChild(cv); cx = cv.getContext('2d');
    var rs = function () { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); };
    rs(); addEventListener('resize', rs);
  }
  function loop() {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(function (p) {
      p.life -= 1 / 60; if (p.life <= 0) return false; p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += p.vr;
      cx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.4)); cx.fillStyle = p.c;
      if (p.rect) { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); } else { cx.beginPath(); cx.arc(p.x, p.y, p.s, 0, 6.283); cx.fill(); }
      return true;
    });
    cx.globalAlpha = 1; raf = parts.length ? requestAnimationFrame(loop) : 0;
  }
  function add(p) { ensure(); parts.push(p); if (!raf) raf = requestAnimationFrame(loop); }
  TM.FX = {
    burst: function (x, y, colors, n) {
      if (TM.settings().reduceMotion) return; colors = colors || ['#3fd2ff', '#8b5cf6', '#fff'];
      for (var i = 0; i < (n || 18); i++) { var a = Math.random() * 6.283, v = 1.5 + Math.random() * 4; add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.06, s: 1.5 + Math.random() * 2.5, c: colors[i % colors.length], life: 0.8, max: 0.8, rot: 0, vr: 0 }); }
    },
    confetti: function () {
      if (TM.settings().reduceMotion) return; var colors = ['#3fd2ff', '#8b5cf6', '#f472b6', '#fbbf24', '#34d399'];
      for (var i = 0; i < 140; i++) add({ x: Math.random() * innerWidth, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, g: 0.04, s: 6 + Math.random() * 6, c: colors[i % 5], life: 3.5, max: 3.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, rect: true });
    }
  };
})(window.TM);
