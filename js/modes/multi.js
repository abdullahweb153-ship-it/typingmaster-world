/* MODE 10 – Multiplayer Race (real players only, through Supabase – see supabase/schema.sql).
   Flow: sign in → create a private room (get a 5-letter code) or join with a code → host starts → server countdown →
   everyone types the same text; progress is sent to the server, which checks it, and the board updates live. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, $$ = TM.$$, I = TM.icon, E = TM.emoji, esc = TM.esc;
  TM.register('multi', function (root) {
    var poll = 0, code = null, session = null, sent = 0, lastSend = 0, state = null, spans = [], finishedLocal = false, rewarded = false, alive = true;
    function head() { return '<div class="head"><button class="btn sm back" id="mp-back">' + I('arrow-left') + ' Back</button><h2>' + I('users') + ' Multiplayer Race</h2><span style="flex:1"></span>' + (code ? '<span class="chip">Room <b>' + code + '</b></span>' : '') + '</div>'; }
    function wireBack() { $('#mp-back', root).onclick = function () { leave(); TM.back(); }; }
    function leave() { alive = false; clearInterval(poll); if (code && TM.Online.enabled()) TM.Online.roomLeave(code).catch(function () {}); }

    if (!TM.Online.configured()) {
      root.innerHTML = head() + '<div class="panel"><h2>' + I('satellite-dish') + ' Real multiplayer needs the online server</h2>' +
        '<p>Multiplayer races are played against <b>real people</b> through a free Supabase backend. This copy of the game is not connected yet, so no races can be created – and we never show fake players.</p>' +
        '<ol class="muted" style="line-height:1.8"><li>Create a free project at supabase.com</li><li>Run <code>supabase/schema.sql</code> in the SQL Editor</li><li>Set <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> in Netlify environment variables</li><li>Reload the game – every player signs in and joins with a room code</li></ol>' +
        '<p class="small muted">Until then, race the computer pace car and your own ghost in <b>Typing Racing</b>.</p><button class="btn primary" id="mp-race">' + I('flag-checkered') + ' Play Typing Racing</button></div>';
      wireBack(); $('#mp-race', root).onclick = function () { TM.go('raceSetup'); }; return;
    }
    function render(html) { root.innerHTML = head() + html; wireBack(); }
    function err(e) { TM.toast(I('triangle-exclamation') + ' ' + esc(e.message || e), 'bad', 4500); }

    function signInView() {
      render('<div class="panel" style="max-width:520px"><h2>' + I('right-to-bracket') + ' Sign in to race online</h2><p class="muted small">Your online name is your player name. Results are checked by the server.</p><div id="mp-acc"></div></div>');
      TM.onlineBox($('#mp-acc', root)); var t = setInterval(function () { if (!alive) return clearInterval(t); if (TM.Online.user()) { clearInterval(t); lobby(); } }, 500);
    }
    function lobby() {
      code = null;
      render('<div class="grid g2"><div class="panel"><h2>' + I('plus') + ' Create a private room</h2><p class="muted">You get a 5-letter code to share with friends (2–6 players).</p>' +
        '<label class="f">Race text</label><div class="seg" id="mp-len"><button data-l="easy" class="on">Easy</button><button data-l="medium">Medium</button><button data-l="hard">Hard</button></div>' +
        '<div style="margin-top:14px"><button class="btn primary" id="mp-create">' + I('plus') + ' Create room</button></div></div>' +
        '<div class="panel"><h2>' + I('right-to-bracket') + ' Join with a code</h2><form id="mp-join" class="row"><input type="text" id="mp-code" maxlength="5" placeholder="ABCDE" value="' + esc(TM.pendingRoomCode || '') + '" style="max-width:160px;text-transform:uppercase;font-family:var(--mono);font-size:22px;letter-spacing:4px" autocomplete="off"><button class="btn primary">' + I('right-to-bracket') + ' Join</button></form>' +
        '<p class="small muted">Signed in as ' + esc(TM.Online.user().email) + '</p></div></div>');
      $$('#mp-len button', root).forEach(function (b) { b.onclick = function () { $$('#mp-len button', root).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); }; });
      $('#mp-create', root).onclick = function () {
        var d = $('#mp-len .on', root).getAttribute('data-l'), text = d === 'hard' ? TM.Texts.paragraph('medium') : TM.Texts.sentences(d === 'easy' ? 'easy' : 'medium', 2).join(' ');
        this.disabled = true; TM.Online.roomCreate(text).then(enter).catch(function (e) { err(e); lobby(); });
      };
      $('#mp-join', root).onsubmit = function (e) { e.preventDefault(); var c = $('#mp-code', root).value.trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(c)) return err('Room codes have 5 letters.'); TM.Online.roomJoin(c).then(enter).catch(err); };
      /* A race invitation (or a room the player just created from Friends) opens directly when the player is already in it. */
      var pend = TM.pendingRoomCode; TM.pendingRoomCode = null;
      if (pend) TM.Online.roomState(pend).then(enter).catch(function () { $('#mp-code', root).value = pend; TM.toast(I('flag-checkered') + ' Your race invitation is in the code box. Press Join.', 'good', 5000); });
    }
    function enter(st) { code = st.code; state = st; waiting(); clearInterval(poll); poll = setInterval(refresh, 700); }
    function refresh() {
      if (!alive || !code) return;
      var p = session && state && state.status === 'racing' && !finishedLocal ? null : TM.Online.roomState(code);
      if (!p) return; p.then(function (st) { if (!alive) return; var prev = state && state.status; state = st; if (st.status === 'waiting') waiting(); else if (prev === 'waiting' || !session) race(); else board(); }).catch(function (e) { if (/not in this room|not found/i.test(e.message)) { clearInterval(poll); err(e); lobby(); } });
    }
    function plist(st) { return st.players.map(function (pl) { return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><span>' + E(pl.host ? '1f451' : '1f697') + ' <b>' + esc(pl.name) + '</b>' + (pl.me ? ' <span class="badge">You</span>' : '') + '</span><span class="muted small">' + (pl.host ? 'Host' : 'Ready') + '</span></div>'; }).join(''); }
    function waiting() {
      render('<div class="grid g2"><div class="panel"><h2>' + I('users') + ' Waiting room</h2><p>Share this code: <b style="font-family:var(--mono);font-size:28px;letter-spacing:6px;color:var(--accent)">' + state.code + '</b> <button class="btn sm" id="mp-copy">' + I('copy') + ' Copy</button></p>' +
        plist(state) + '<p class="small muted" style="margin-top:10px">' + state.players.length + ' / ' + state.max + ' players</p>' +
        (state.isHost ? '<button class="btn primary big" id="mp-start"' + (state.players.length < 2 ? ' disabled' : '') + '>' + I('flag-checkered') + ' Start race</button>' + (state.players.length < 2 ? '<p class="small muted">Waiting for at least one more player…</p>' : '') : '<p class="muted">Waiting for the host to start…</p>') +
        '</div><div class="panel"><h2>' + I('paragraph') + ' Race text</h2><p style="font-family:var(--mono);line-height:1.6">' + esc(state.text) + '</p></div></div>');
      $('#mp-copy', root).onclick = function () { try { navigator.clipboard.writeText(state.code); TM.toast(I('check') + ' Code copied', 'good'); } catch (e) { /* ignore */ } };
      if ($('#mp-start', root)) $('#mp-start', root).onclick = function () { this.disabled = true; TM.Online.roomStart(code).then(function (st) { state = st; race(); }).catch(err); };
    }
    function race() {
      if (session) return board();
      render('<div class="panel" id="mp-board"></div><div class="hud" style="margin-top:14px"><div class="stat"><small>WPM</small><b id="mp-wpm">0</b></div><div class="stat acc"><small>Accuracy</small><b id="mp-acc2">100%</b></div><div class="stat"><small>Status</small><b id="mp-st">Get ready</b></div></div>' +
        '<div class="typebox"><div class="text" id="mp-text" style="--fs:24px"></div></div>');
      var textEl = $('#mp-text', root); spans = [];
      state.text.split('').forEach(function (ch) { var s = document.createElement('span'); s.textContent = ch; textEl.appendChild(s); spans.push(s); });
      session = new TM.TypingSession({ text: state.text, onChange: function () { paint(); maybeSend(); }, onFinish: function () { finishedLocal = true; send(true); } });
      paint(); board();
      var startAt = performance.now() + Math.max(0, (state.startIn || 0) * 1000);
      var cd = setInterval(function () { if (!alive) return clearInterval(cd); var left = Math.ceil((startAt - performance.now()) / 1000);
        if (left > 0) { $('#mp-st', root).textContent = 'Starts in ' + left; } else { clearInterval(cd); $('#mp-st', root).textContent = 'GO!'; TM.Audio.beep(true); TM.keyHandler = onKey; } }, 100);
      clearInterval(poll); poll = setInterval(function () { if (finishedLocal) { TM.Online.roomState(code).then(function (st) { state = st; board(); }).catch(function () {}); } else send(false); }, 900);
    }
    function paint() { var n = session.typed.length; spans.forEach(function (s, i) { var t = session.typed[i]; s.className = (t ? (t.ok ? 'ok' : 'no') : '') + (i === n ? ' cur' : ''); });
      var st = session.stats(); $('#mp-wpm', root).textContent = Math.round(st.wpm); $('#mp-acc2', root).textContent = TM.round(st.acc, 1) + '%'; }
    function onKey(k) { if (!session || finishedLocal) return; if (k.back) return session.backspace(k.word); TM.Online.beginRun(); var r = session.key(k.ch); if (r) { TM.Audio.key(); if (!r.ok) TM.Audio.bad(); } }
    function maybeSend() { if (performance.now() - lastSend > 450) send(false); }
    function send(final) {
      if (!session || (!final && finishedLocal && rewarded)) return; lastSend = performance.now(); var s = session.stats();
      if (!final && s.chars === sent) return; sent = s.chars;
      TM.Online.roomProgress(code, s.chars, s.correctChars, session.errors).then(function (st) { state = st; board(); if (final) done(); }).catch(function (e) { if (final) err(e); });
    }
    function board() {
      var el = $('#mp-board', root); if (!el || !state) return;
      el.innerHTML = '<h2>' + I('flag-checkered') + ' Live race · ' + state.status + '</h2>' + state.players.map(function (pl) {
        var pct = Math.min(100, pl.typed / state.length * 100);
        return '<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>' + (pl.place ? E(['1f947', '1f948', '1f949'][pl.place - 1] || '1f3c1') : E('1f697')) + ' <b>' + esc(pl.name) + '</b>' + (pl.me ? ' (you)' : '') + '</span><span class="muted small">' + (pl.done ? pl.wpm + ' WPM · place ' + pl.place : Math.round(pct) + '%') + '</span></div>' +
          '<div class="bar" style="height:12px"><i style="width:' + pct + '%;' + (pl.me ? '' : 'background:linear-gradient(90deg,#f472b6,#fbbf24)') + '"></i></div></div>';
      }).join('');
      var mine = state.players.filter(function (pl) { return pl.me; })[0];
      if (finishedLocal && rewarded && mine && mine.place) $('#mp-st', root).textContent = 'Finished · place ' + mine.place + (state.status === 'finished' ? ' · race over' : '');
    }
    function done() {
      if (rewarded) return; rewarded = true; TM.keyHandler = null; var s = session.stats(), me = state.players.filter(function (pl) { return pl.me; })[0] || {};
      var p = TM.Store.player(); p.records.mpRaces += 1; if (me.place === 1) p.records.raceWins += 1;
      var out = TM.Rewards.finish({ mode: 'multi', label: 'Multiplayer Race', difficulty: 'intermediate', wpm: s.wpm, acc: s.acc, chars: s.chars, correctChars: s.correctChars, keys: session.keys, correctKeys: session.correctKeys, ms: s.ms, extraCoins: me.place === 1 ? 30 : 0, extraLabel: 'Multiplayer win' });
      $('#mp-st', root).textContent = 'Finished · place ' + (me.place || '–'); TM.celebrate(out); if (me.place === 1) TM.FX.confetti();
      var b = document.createElement('div'); b.className = 'row'; b.style.marginTop = '14px'; b.innerHTML = '<button class="btn primary" id="mp-new">' + I('rotate-right') + ' New room</button>';
      root.appendChild(b); $('#mp-new', root).onclick = function () { session = null; finishedLocal = false; rewarded = false; sent = 0; clearInterval(poll); lobby(); };
    }
    TM.escHandler = function () { TM.confirm('Leave the multiplayer race?', function () { leave(); TM.back(); }); };
    render('<p class="muted">Connecting…</p>');
    TM.Online.ready().then(function () { if (TM.Online.user()) lobby(); else signInView(); }).catch(function (e) { render('<div class="panel"><p>' + esc(e.message) + '</p></div>'); });
    return { cleanup: function () { leave(); TM.escHandler = null; }, noReturn: true };
  });
})(window.TM);
