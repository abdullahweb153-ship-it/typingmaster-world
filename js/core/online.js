/* Optional online features through Supabase (see config.js and supabase/schema.sql).
   Without configuration the game is fully offline and this module stays disabled – nothing is faked. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var cfg = window.TM_CONFIG || {}, sb = null, user = null, loading = null;
  function configured() { return !!(cfg.supabaseUrl && cfg.supabaseAnonKey && /^https:\/\//.test(cfg.supabaseUrl)); }
  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'js/vendor/supabase.js'; s.onload = res; s.onerror = function () { rej(new Error('Could not load the Supabase library.')); }; document.head.appendChild(s);
    });
    return loading;
  }
  function err(e) { return new Error((e && (e.message || e.error_description)) || 'Online request failed.'); }
  async function rpc(name, args) { await TM.Online.ready(); var r = await sb.rpc(name, args || {}); if (r.error) throw err(r.error); return r.data; }

  TM.Online = {
    configured: configured,
    enabled: function () { return configured() && !!sb && !!user; },
    ready: async function () {
      if (!configured()) throw new Error('Online mode is not set up. Configure SUPABASE_URL and SUPABASE_ANON_KEY in your environment and rebuild the site.');
      if (sb) return sb; await loadLib(); sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      var s = await sb.auth.getSession(); user = s.data && s.data.session ? s.data.session.user : null; return sb;
    },
    user: function () { return user; },
    signIn: async function (email, password) { await this.ready(); var r = await sb.auth.signInWithPassword({ email: email, password: password }); if (r.error) throw err(r.error); user = r.data.user; return user; },
    signUp: async function (email, password, username) {
      await this.ready(); var r = await sb.auth.signUp({ email: email, password: password, options: { data: { username: username } } }); if (r.error) throw err(r.error);
      user = r.data.session ? r.data.user : null; return { user: r.data.user, needsConfirm: !r.data.session };
    },
    signOut: async function () { if (sb) await sb.auth.signOut(); user = null; },
    /* Server re-calculates WPM / accuracy from the raw counts and rejects impossible results. */
    submitResult: function (r) { return rpc('tm_submit_result', { p_mode: r.mode, p_chars: r.chars, p_correct_chars: r.correctChars, p_keys: r.keys || r.chars, p_correct_keys: r.correctKeys || r.correctChars, p_ms: Math.round(r.ms) }); },
    leaderboard: function (mode) { return rpc('tm_leaderboard', { p_mode: mode || 'all' }); },
    isAdmin: function () { return rpc('tm_is_admin'); },
    loadContent: async function () { await this.ready(); var r = await sb.from('tm_content').select('data, updated_at').eq('id', 'published').maybeSingle(); if (r.error) throw err(r.error); return r.data; },
    publishContent: function (data) { return rpc('tm_publish_content', { p_data: data }); },
    adminPlayers: function () { return rpc('tm_admin_players'); },
    adminAddAdmin: function (email) { return rpc('tm_admin_add', { p_email: email }); },
    /* ---- multiplayer race rooms (real players only) ---- */
    roomCreate: function (text) { return rpc('tm_room_create', { p_text: text }); },
    roomJoin: function (code) { return rpc('tm_room_join', { p_code: code }); },
    roomState: function (code) { return rpc('tm_room_state', { p_code: code }); },
    roomStart: function (code) { return rpc('tm_room_start', { p_code: code }); },
    roomProgress: function (code, typed, correct, errors) { return rpc('tm_room_progress', { p_code: code, p_typed: typed, p_correct: correct, p_errors: errors }); },
    roomLeave: function (code) { return rpc('tm_room_leave', { p_code: code }); }
  };
})(window.TM);
