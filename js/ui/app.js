/* App shell: navigation, top bar, modal, toasts, themes, global keyboard routing. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var $ = TM.$, screens = {}, current = null, stack = [];
  TM.screens = screens;
  TM.register = function (name, fn) { screens[name] = fn; };

  /* ---------- navigation ---------- */
  TM.go = function (name, params, opts) {
    if (/^(run|rain|race|multi)$/.test(name) && TM.Online && TM.Online.enabled && TM.Online.enabled()) TM.Online.beginRun();
    opts = opts || {};
    if (current && current.cleanup) { try { current.cleanup(); } catch (e) { console.error(e); } }
    if (!opts.back && current && current.name !== name && !current.noReturn) stack.push({ name: current.name, params: current.params }); if (stack.length > 20) stack.shift();
    TM.keyHandler = null; TM.enterHandler = null; var main = $('#app'); main.innerHTML = ''; window.scrollTo(0, 0);
    var sec = document.createElement('section'); sec.className = 'screen'; sec.id = 's-' + name; main.appendChild(sec);
    current = { name: name, params: params || {}, cleanup: null };
    var res = screens[name] ? screens[name](sec, params || {}) : null; if (res && res.cleanup) current.cleanup = res.cleanup; if (res && res.noReturn) current.noReturn = true;
    var menu = ['home', 'modes', 'learn', 'finger', 'leaderboard', 'achievements', 'profile', 'settings', 'shop'].indexOf(name) >= 0;
    if (menu) TM.Bg3D.start(); else TM.Bg3D.pause();
    TM.setBgPhoto(res && res.photo || (menu ? 'assets/img/earth-night.jpg' : null));
    document.body.setAttribute('data-screen', name); TM.renderTop();
    try { history.replaceState(null, '', '#' + name); } catch (e) { /* file:// may refuse */ }
  };
  TM.back = function () { var n = stack.pop() || { name: 'home' }; TM.go(n.name, n.params, { back: true }); };
  TM.current = function () { return current; };
  TM.setBgPhoto = function (url) { var el = $('#bg-photo'); el.style.backgroundImage = url ? 'url("' + url + '")' : 'none'; el.style.opacity = url ? '' : 0; };

  /* ---------- global keys: forwarded to the active game ---------- */
  document.addEventListener('keydown', function (e) {
    TM.Audio.unlock();
    if ($('#modal').classList.contains('open')) { if (e.key === 'Escape' && !TM.modalLocked) TM.closeModal(); return; }
    var tag = (e.target && e.target.tagName) || '';
    if ((tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && !e.target.classList.contains('capture')) return;
    if (e.key === 'Enter' && TM.enterHandler && !e.repeat) { e.preventDefault(); TM.enterHandler(); return; }
    if (TM.keyHandler) {
      if (e.key === 'Escape') { e.preventDefault(); if (TM.escHandler) TM.escHandler(); return; }
      var k = TM.keyFromEvent(e); if (!k) return;
      e.preventDefault(); TM.keyHandler(k, e);
    }
  });
  document.addEventListener('pointerdown', function () { TM.Audio.unlock(); }, { once: true });

  /* ---------- theme ---------- */
  TM.applyTheme = function () {
    var p = TM.Store.player(), c = TM.content(), id = p ? p.equip.theme : c.settings.defaultTheme;
    var th = c.themes.filter(function (t) { return t.id === id; })[0] || c.themes[0], cols = TM.merge(th.colors, c.settings.customColors && id === c.settings.defaultTheme ? c.settings.customColors : null);
    var r = document.documentElement.style; Object.keys(cols).forEach(function (k) { r.setProperty('--' + k, cols[k]); });
    document.body.classList.toggle('reduce', !!TM.settings().reduceMotion);
  };

  /* ---------- top bar ---------- */
  TM.renderTop = function () {
    var p = TM.Store.player(), el = $('#topbar-right'); if (!el) return;
    if (!p) { el.innerHTML = ''; return; }
    var lv = TM.Rewards.levelInfo(p.xp), s = TM.settings();
    el.innerHTML = '<span class="chip hide-m" title="Login streak (days in a row)">' + TM.emoji('1f525') + (p.login.streak || 0) + '</span>' +
      '<span class="chip" title="Coins">' + TM.emoji('1fa99') + '<b id="top-coins">' + p.coins + '</b></span>' +
      '<button class="chip pchip" id="top-profile" title="Player profile">' + TM.avatarHtml(p) + '<span><b>' + TM.esc(p.name) + '</b><br><small class="muted">Level ' + lv.level + '</small></span><span class="lvbar"><i style="width:' + lv.pct + '%"></i></span></button>' +
      '<button class="iconbtn" id="top-sound" title="' + (s.muted ? 'Sound off' : 'Sound on') + '">' + TM.icon(s.muted ? 'volume-xmark' : 'volume-high') + '</button>' +
      '<button class="iconbtn" id="top-settings" title="Settings">' + TM.icon('gear') + '</button>';
    $('#top-profile').onclick = function () { TM.go('profile'); };
    $('#top-settings').onclick = function () { TM.go('settings'); };
    $('#top-sound').onclick = function () { var st = TM.settings(); st.muted = !st.muted; TM.saveSettings(st); TM.Audio.apply(); TM.renderTop(); };
  };
  TM.avatarHtml = function (p, big) {
    var pic = TM.safeAvatar(p.avatar);
    return pic ? '<img class="avatar' + (big ? ' big' : '') + '" src="' + TM.esc(pic) + '" alt="">' : '<span class="avatar' + (big ? ' big' : '') + '">' + TM.esc((p.name || '?').charAt(0).toUpperCase()) + '</span>';
  };

  /* ---------- modal + toasts ---------- */
  TM.modal = function (html, opts) {
    opts = opts || {}; var m = $('#modal'); m.innerHTML = '<div class="box panel">' + html + '</div>'; m.classList.add('open'); TM.modalLocked = !!opts.locked;
    if (TM.currentRun && TM.currentRun.pause) TM.currentRun.pause();
    m.onclick = function (e) { if (e.target === m && !opts.locked) TM.closeModal(); };
    TM.$$('[data-close]', m).forEach(function (b) { b.onclick = function () { TM.closeModal(); }; });
    var f = m.querySelector('[autofocus]'); if (f) setTimeout(function () { f.focus(); }, 50);
    return m.firstChild;
  };
  TM.closeModal = function () { var m = $('#modal'); m.classList.remove('open'); m.innerHTML = ''; TM.modalLocked = false; if (TM.onModalClose) { var f = TM.onModalClose; TM.onModalClose = null; f(); } };
  TM.toast = function (html, kind, ms) {
    var t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.innerHTML = html; $('#toasts').appendChild(t);
    setTimeout(function () { t.style.opacity = 0; t.style.transition = '.3s'; setTimeout(function () { t.remove(); }, 320); }, ms || 3200);
  };
  TM.confirm = function (msg, yes) {
    var b = TM.modal('<h2>' + TM.icon('circle-info') + ' Please confirm</h2><p>' + msg + '</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancel</button><button class="btn primary" id="cf-yes">Yes</button></div>');
    b.querySelector('#cf-yes').onclick = function () { TM.closeModal(); yes(); };
  };
  TM.celebrate = function (out) {
    if (!out) return;
    if (out.levelUp) { TM.Audio.level(); TM.FX.confetti(); TM.toast(TM.emoji('2b50') + '<b>Level up! You are now level ' + out.levelUp + '</b>', 'good', 4500); }
    (out.newAchievements || []).forEach(function (a, i) { setTimeout(function () { TM.Audio.achievement(); TM.toast(TM.emoji(a.icon) + '<span><b>Achievement: ' + TM.esc(a.title) + '</b><br><small>+' + (a.coins || 0) + ' coins</small></span>', 'good', 4500); }, 600 + i * 900); });
    TM.renderTop();
  };

  /* ---------- first run: create a player ---------- */
  TM.askName = function (then, canCancel) {
    var b = TM.modal('<h2>' + TM.emoji('2328') + ' Welcome to Typing Master</h2><p class="muted">Create your player profile. Your progress is saved in this browser on this device.</p>' +
      '<form id="nm-f" class="grid"><label class="f">Player name<input type="text" id="nm-i" maxlength="20" autocomplete="off" placeholder="e.g. Ali" autofocus></label><p id="nm-err" class="small" style="color:var(--bad)"></p>' +
      '<div class="row" style="justify-content:flex-end">' + (canCancel ? '<button type="button" class="btn" data-close>Cancel</button>' : '') + '<button class="btn primary">' + TM.icon('play') + ' Start</button></div></form>', { locked: !canCancel });
    b.querySelector('#nm-f').onsubmit = function (e) {
      e.preventDefault();
      try { TM.Store.createProfile(b.querySelector('#nm-i').value); TM.closeModal(); TM.applyTheme(); TM.renderTop(); then && then(); }
      catch (er) { b.querySelector('#nm-err').textContent = er.message; }
    };
  };

  /* ---------- boot ---------- */
  TM.boot = function () {
    TM.applyTheme(); TM.Bg3D.init($('#bg3d'));
    $('#brand').onclick = function () { TM.go('home'); };
    var start = function () {
      var r = TM.Rewards.dailyLogin(); TM.renderTop();
      var h = (location.hash || '').slice(1); TM.go(screens[h] && ['run', 'results', 'rain', 'race', 'multi'].indexOf(h) < 0 ? h : 'home');
      if (r) setTimeout(function () { TM.toast(TM.emoji('1f381') + '<span><b>Daily login reward: +' + r.coins + ' coins</b><br><small>Login streak: ' + r.streak + ' day' + (r.streak > 1 ? 's' : '') + '</small></span>', 'good', 4500); }, 700);
    };
    if (TM.Online.configured()) TM.Online.ready().then(function () { return TM.Online.loadContent(); }).then(function (row) { if (row && row.data) { TM.setRemoteContent(row.data); TM.applyTheme(); } }).catch(function () { /* offline: use local content */ });
    if (!TM.Store.player()) { TM.go('home'); TM.askName(start); } else start();
    var s = TM.settings(); if (s.musicOn) document.addEventListener('pointerdown', function () { TM.Audio.apply(); }, { once: true });
  };
})(window.TM);
