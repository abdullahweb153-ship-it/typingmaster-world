/* Save system. All data lives in this browser's LocalStorage (it belongs to this browser and device only).
   Keys: tm_profiles (player list), tm_p_<id> (one player's progress), tm_settings (device settings),
   tm_content_published / tm_content_draft (admin content), tm_admins (local admin accounts, hashed). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var ls = TM.ls;

  /* ---------- content (defaults + admin published overrides) ---------- */
  var contentCache = null;
  TM.content = function () {
    if (!contentCache) {
      var pub = ls.get('tm_content_published', null);
      contentCache = TM.merge(TM.DEFAULT_CONTENT, pub && pub.data ? pub.data : null);
    }
    return contentCache;
  };
  TM.setRemoteContent = function (data) { contentCache = TM.merge(TM.DEFAULT_CONTENT, data); };
  TM.resetContentCache = function () { contentCache = null; };

  /* ---------- device settings ---------- */
  var SETTINGS_DEFAULT = { sfx: 0.6, music: 0.25, musicOn: false, muted: false, keySound: 'click', showKeyboard: true, showHands: true, virtualKeyboard: 'auto',
    fontSize: 30, reduceMotion: false, strict: false, caret: 'line' };
  TM.settings = function () {
    var s = ls.get('tm_settings', null), cs = TM.content().settings;
    var base = TM.merge(SETTINGS_DEFAULT, cs.playerDefaults || null);   // admin "Game Settings" = defaults for new devices
    if (!s) { var a = cs.audio || {}; s = TM.merge(base, { sfx: a.sfx, music: a.music, musicOn: a.musicOn, keySound: a.keySound }); }
    return TM.merge(base, s);
  };
  TM.saveSettings = function (s) { ls.set('tm_settings', s); };

  /* ---------- player profiles ---------- */
  function blankPlayer(name) {
    return { name: name, avatar: null, created: Date.now(), xp: 0, coins: 100, games: 0, chars: 0, correctChars: 0, keystrokes: 0, typingMs: 0,
      wpmSum: 0, accSum: 0, bestWpm: 0, bests: {}, history: [], achievements: {},
      unlocks: { themes: ['neon'], keyboards: ['classic'], cars: ['race'] }, equip: { theme: 'neon', keyboard: 'classic', car: 'race' },
      daily: { last: null, streak: 0, best: 0, done: {} }, login: { last: null, streak: 0 }, missions: { date: null, progress: {}, claimed: {} },
      learn: {}, finger: {}, fingerStats: {}, selfAssess: [],
      records: { endless: 0, maxMult: 0, rainBest: 0, rainWords: 0, raceWins: 0, perfect: 0, mpRaces: 0 },
      /* V2 features: per-session ledger, per-key totals, goals, custom tests, playlists, challenges, certificates, seasons */
      sessions: [], keyStats: {}, goals: { daily: { games: 2, chars: 300 }, weekly: { games: 10, chars: 3000, wpm: 40 } },
      customTests: [], playlists: [], challenges: {}, certs: [], seasons: { awarded: {} } };
  }
  TM.Store = {
    profiles: function () { return ls.get('tm_profiles', { activeId: null, list: [] }); },
    saveProfiles: function (p) { ls.set('tm_profiles', p); },
    createProfile: function (name) {
      name = TM.valid.text(name, 1, 20); if (!name) throw new Error('Please type a name (1–20 characters).');
      var p = this.profiles(), id = TM.uid();
      if (p.list.some(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })) throw new Error('That name is already used on this device.');
      p.list.push({ id: id, name: name, created: Date.now() }); p.activeId = id; this.saveProfiles(p);
      ls.set('tm_p_' + id, blankPlayer(name)); this._cache = null; return id;
    },
    switchTo: function (id) { var p = this.profiles(); if (p.list.some(function (x) { return x.id === id; })) { p.activeId = id; this.saveProfiles(p); this._cache = null; } },
    deleteProfile: function (id) {
      var p = this.profiles(); p.list = p.list.filter(function (x) { return x.id !== id; }); if (p.activeId === id) p.activeId = p.list[0] ? p.list[0].id : null;
      this.saveProfiles(p); ls.del('tm_p_' + id); this._cache = null;
    },
    activeId: function () { return this.profiles().activeId; },
    player: function () {
      var id = this.activeId(); if (!id) return null;
      if (this._cache && this._cache.id === id) return this._cache.data;
      var d = TM.merge(blankPlayer(''), ls.get('tm_p_' + id, blankPlayer('Player')));
      this._cache = { id: id, data: d }; return d;
    },
    load: function (id) { return TM.merge(blankPlayer(''), ls.get('tm_p_' + id, blankPlayer('Player'))); },
    write: function (id, data) { ls.set('tm_p_' + id, data); if (this._cache && this._cache.id === id) this._cache.data = data; },
    save: function () { var id = this.activeId(); if (id && this._cache) ls.set('tm_p_' + id, this._cache.data); },
    allPlayers: function () { var self = this; return this.profiles().list.map(function (x) { return { id: x.id, data: self.load(x.id) }; }); },

    /* Full local backup (all players + settings). Content edits are backed up from the Admin Panel. */
    exportAll: function () {
      var out = { app: 'Typing Master', kind: 'player-backup', version: 1, exported: new Date().toISOString(), profiles: this.profiles(), players: {}, settings: TM.settings() };
      out.profiles.list.forEach(function (x) { out.players[x.id] = ls.get('tm_p_' + x.id, null); });
      return out;
    },
    importAll: function (obj) {
      obj = TM.cleanImport(obj);
      if (!obj || obj.app !== 'Typing Master' || obj.kind !== 'player-backup' || !obj.profiles || !Array.isArray(obj.profiles.list)) throw new Error('This is not a Typing Master player backup file.');
      obj.profiles.list.forEach(function (x) {
        if (!/^[a-z0-9]{6,24}$/.test(x.id)) throw new Error('Backup contains an invalid player id.');
        if (obj.players[x.id]) ls.set('tm_p_' + x.id, TM.merge(blankPlayer(x.name), sameTypes(obj.players[x.id], blankPlayer(x.name))));
      });
      this.saveProfiles(obj.profiles); if (obj.settings) TM.saveSettings(obj.settings); this._cache = null;
    }
  };
  TM.blankPlayer = blankPlayer;
  /* Imported files are untrusted: drop markup, unsafe avatars, prototype keys and wrongly typed player numbers. */
  TM.safeAvatar = function (v) { return typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/.test(v) ? v : null; };
  TM.cleanImport = function clean(v, key) {
    if (key === 'avatar') return TM.safeAvatar(v);
    if (typeof v === 'string') return v.replace(key === 'text' ? /[<>]/g : /[<>"`]/g, '');
    if (Array.isArray(v)) return v.map(function (x) { return clean(x, key); });
    if (!v || typeof v !== 'object') return v;
    var o = {}; Object.keys(v).forEach(function (k) { if (!/^(__proto__|constructor|prototype)$/.test(k) && !/[<>"'`]/.test(k)) o[k] = clean(v[k], k); });
    return o;
  };
  function sameTypes(v, tpl) {
    Object.keys(v).forEach(function (k) {
      var t = tpl[k]; if (t === null || t === undefined) return;
      if (typeof t !== typeof v[k] || Array.isArray(t) !== Array.isArray(v[k])) delete v[k];
      else if (typeof t === 'object' && !Array.isArray(t)) sameTypes(v[k], t);
    });
    return v;
  }
})(window.TM);
