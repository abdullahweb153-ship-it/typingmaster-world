/* Small helpers shared by the game and the admin panel. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  TM.$ = function (s, r) { return (r || document).querySelector(s); };
  TM.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  TM.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  TM.clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  TM.round = function (x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; };
  TM.fmtTime = function (ms) { var s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); };
  TM.fmtLong = function (ms) { var m = Math.round(ms / 60000); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
  TM.today = function (d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  TM.daysBetween = function (a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); };
  TM.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  TM.clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  /* Seeded random (mulberry32) – used for the Daily Challenge so everyone gets the same text on the same day. */
  TM.rng = function (seed) {
    var a = typeof seed === 'number' ? seed : TM.hashStr(String(seed));
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  };
  TM.hashStr = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  TM.shuffle = function (arr, rnd) { rnd = rnd || Math.random; var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  TM.pick = function (arr, rnd) { return arr[Math.floor((rnd || Math.random)() * arr.length)]; };
  /* Deep merge: plain objects merge, arrays and values replace. */
  TM.merge = function (base, over) {
    if (over == null) return TM.clone(base);
    if (Array.isArray(base) || Array.isArray(over) || typeof base !== 'object' || typeof over !== 'object' || base === null) return TM.clone(over);
    var out = TM.clone(base);
    Object.keys(over).forEach(function (k) { out[k] = (k in base) ? TM.merge(base[k], over[k]) : TM.clone(over[k]); });
    return out;
  };
  TM.ls = {
    get: function (k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn('Save failed', e); TM.toast && TM.toast('Could not save – browser storage is full or blocked.', 'bad'); return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  /* Password hashing for the local admin (PBKDF2-SHA256, 150k rounds, random salt). Nothing secret is stored in the code. */
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  TM.hashPassword = async function (password, saltHex) {
    var salt = saltHex ? new Uint8Array(saltHex.match(/../g).map(function (h) { return parseInt(h, 16); })) : crypto.getRandomValues(new Uint8Array(16));
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
    return { salt: hex(salt), hash: hex(bits) };
  };
  TM.randomToken = function () { return hex(crypto.getRandomValues(new Uint8Array(24))); };
  /* Input validation used by the admin panel. */
  TM.valid = {
    text: function (s, min, max) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length >= (min || 1) && s.length <= (max || 2000) ? s : null; },
    num: function (v, min, max) { var n = Number(v); return isFinite(n) && n >= min && n <= max ? n : null; },
    color: function (v) { return /^#[0-9a-fA-F]{6}$/.test(v) ? v : null; },
    id: function (v) { return /^[a-z0-9_-]{2,30}$/.test(v) ? v : null; },
    typeable: function (s) { return /^[\x20-\x7E]+$/.test(s); }
  };
  TM.download = function (name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  TM.readFile = function (file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsText(file); }); };
  TM.resizeImage = function (file, size) {
    return new Promise(function (res, rej) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return rej(new Error('Please choose a PNG, JPG, WebP or GIF picture.'));
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = size; var x = c.getContext('2d'), s = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { rej(new Error('That picture could not be read.')); }; img.src = url;
    });
  };
})(window.TM);
