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
    /* The server issues each attempt and measures the time itself. */
    attemptStart: function (kind, ref) { return rpc('tm_attempt_start', { p_kind: kind, p_ref: ref || null }); },
    /* Called on every typed character; only the first one in a round asks the server for an attempt. */
    beginRun: function () { if (this.run || !this.enabled()) return; this.run = this.attemptStart('practice'); this.run.catch(function () {}); },
    resetRun: function () { this.run = null; },
    submitResult: function (r) { var run = this.run; this.run = null; if (!run) return Promise.reject(new Error('No server attempt.'));
      return run.then(function (id) { return rpc('tm_submit_result', { p_attempt: id, p_mode: r.mode, p_chars: r.chars, p_correct_chars: r.correctChars, p_keys: r.keys || r.chars, p_correct_keys: r.correctKeys || r.correctChars, p_ms: Math.round(r.serverMs || r.ms) }); }); },
    leaderboard: function (mode) { return rpc('tm_leaderboard', { p_mode: mode || 'all' }); },
    isAdmin: function () { return rpc('tm_is_admin'); },
    loadContent: async function () { await this.ready(); await sb.rpc('tm_apply_due_publishes').catch(function () { /* scheduler is best effort; the published content is still read */ }); var r = await sb.from('tm_content').select('data, updated_at').eq('id', 'published').maybeSingle(); if (r.error) throw err(r.error); return r.data; },
    publishContent: function (data) { return rpc('tm_publish_content', { p_data: data }); },
    adminPlayers: function () { return rpc('tm_admin_players'); },
    adminAddAdmin: function (email) { return rpc('tm_admin_add', { p_email: email }); },
    /* ---- multiplayer race rooms (real players only) ---- */
    roomCreate: function (text) { return rpc('tm_room_create', { p_text: text }); },
    roomJoin: function (code) { return rpc('tm_room_join', { p_code: code }); },
    roomState: function (code) { return rpc('tm_room_state', { p_code: code }); },
    roomStart: function (code) { return rpc('tm_room_start', { p_code: code }); },
    roomProgress: function (code, typed, correct, errors) { return rpc('tm_room_progress', { p_code: code, p_typed: typed, p_correct: correct, p_errors: errors }); },
    roomLeave: function (code) { return rpc('tm_room_leave', { p_code: code }); },
    roomSpectate: function (code) { return rpc('tm_room_spectate', { p_code: code }); },
    /* ---- V2: friends (friend codes, both sides accept) ---- */
    friendCode: function () { return rpc('tm_my_friend_code'); },
    friendRequest: function (code) { return rpc('tm_friend_request', { p_code: code }); },
    friendRespond: function (other, accept) { return rpc('tm_friend_respond', { p_other: other, p_accept: !!accept }); },
    friendRemove: function (other) { return rpc('tm_friend_remove', { p_other: other }); },
    friendList: function () { return rpc('tm_friend_list'); },
    /* ---- V2: classrooms ---- */
    classCreate: function (name) { return rpc('tm_class_create', { p_name: name }); },
    classJoin: function (code) { return rpc('tm_class_join', { p_code: code }); },
    classList: function () { return rpc('tm_class_list'); },
    classDetail: function (id) { return rpc('tm_class_detail', { p_class: id }); },
    assignmentCreate: function (classId, title, text, due) { return rpc('tm_assignment_create', { p_class: classId, p_title: title, p_text: text, p_due: due || null }); },
    assignmentGet: function (id) { return rpc('tm_assignment_get', { p_id: id }); },
    assignmentSubmit: function (id, r) { return rpc('tm_assignment_submit', typedArgs(id, r)); },
    /* ---- V2: tournaments ---- */
    tournamentList: function () { return rpc('tm_tournament_list'); },
    tournamentSubmit: function (id, r) { return rpc('tm_tournament_submit', typedArgs(id, r)); },
    tournamentBoard: function (id) { return rpc('tm_tournament_board', { p_id: id }); },
    adminCreateTournament: function (title, text, starts, ends) { return rpc('tm_admin_create_tournament', { p_title: title, p_text: text, p_starts: starts, p_ends: ends }); },
    /* ---- V2: weekly seasons (server ranking by XP) ---- */
    seasonBoard: function (weekDate) { return rpc('tm_season_board', { p_week: weekDate || null }); },
    seasonClose: function (weekDate) { return rpc('tm_season_close', { p_week: weekDate }); },
    /* ---- V2: scheduled content (admin) ---- */
    schedulePublish: function (at, data) { return rpc('tm_schedule_publish', { p_at: at, p_data: data }); },
    scheduleList: function () { return rpc('tm_schedule_list'); },
    scheduleCancel: function (id) { return rpc('tm_schedule_cancel', { p_id: id }); },
    /* ---- V3: verifiable certificates (server decides eligibility; anyone may verify a code) ---- */
    certificateIssue: function (name) { return rpc('tm_certificate_issue', { p_name: name }); },
    certificateMine: function () { return rpc('tm_certificate_mine'); },
    certificateVerify: function (code) { return rpc('tm_verify_certificate', { p_code: code }); },
    /* ---- V3: cloud backup (one slot per player; the server checks the shape and size) ---- */
    backupSave: function (data) { return rpc('tm_backup_save', { p_data: data }); },
    backupLoad: function () { return rpc('tm_backup_load'); },
    /* ---- V3: battle invitations between accepted friends ---- */
    battleInvite: function (friendId, room) { return rpc('tm_battle_invite', { p_friend: friendId, p_room: room }); },
    battleInbox: function () { return rpc('tm_battle_inbox'); },
    battleRespond: function (id, accept) { return rpc('tm_battle_respond', { p_id: id, p_accept: !!accept }); },
    /* ---- V3: teacher report and admin analytics (server-side role checks) ---- */
    classReport: function (classId) { return rpc('tm_class_report', { p_class: classId }); },
    adminCertificates: function (q) { return rpc('tm_admin_certificates', { p_search: q }); },
    adminCertificateSet: function (code, revoked, reason) { return rpc('tm_admin_certificate_set', { p_code: code, p_revoked: revoked, p_reason: reason }); },
    securityRecord: function (event) { return rpc('tm_security_record', { p_event: event }); },
    securityHistory: function () { return rpc('tm_security_history'); },
    adminLogs: function (q) { return rpc('tm_admin_logs', { p_search: q }); },
    adminStats: function () { return rpc('tm_admin_stats'); },
    /* ---- V3: optional Google sign-in (needs the Google provider enabled in Supabase; see README) ---- */
    signInGoogle: async function () {
      await this.ready();
      var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (r.error) throw err(r.error);
      return r.data;
    }
  };
  /* the server compares the typed text with its own copy; the client never sends a score */
  function typedArgs(id, r) { return { p_id: id, p_attempt: r.attempt, p_typed: r.typed, p_keys: r.keys, p_correct_keys: r.correctKeys, p_ms: Math.round(r.ms) }; }
})(window.TM);
