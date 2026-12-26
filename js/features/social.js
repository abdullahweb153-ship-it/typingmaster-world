/* V2 online screens: Global Tournaments, Classroom, Friends, Spectate a race.
   Everything here needs the online server (Supabase, see supabase/v2_features.sql). Without it, each screen says so
   and shows no data. Results are never computed in the browser for the server: only raw counts are sent, and the
   server re-checks them (see tm_check_run in the migration). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var F = TM.Feat, $ = TM.$, $$ = TM.$$, I = TM.icon, esc = TM.esc;
  var poll = null;

  function on() { return TM.Online.configured(); }
  function err(e) { TM.toast(I('triangle-exclamation') + ' ' + esc((e && e.message) || 'Request failed.'), 'bad', 4500); }
  function setup(root, title, icon, body) {
    root.innerHTML = '<div class="head"><button class="btn sm back" data-back>' + I('arrow-left') + ' Back</button><h2>' + I(icon) + ' ' + esc(title) + '</h2></div>' + body;
    $$('[data-back]', root).forEach(function (b) { b.onclick = function () { TM.back(); }; });
  }
  function notConfigured(root, title, icon) {
    setup(root, title, icon, '<div class="panel"><h2>' + I('satellite-dish') + ' Online server not connected</h2>' +
      '<p>This feature needs the online server (Supabase). This copy of the game is not connected, so nothing is shown and no fake players or results are created.</p>' +
      '<p class="small muted">Setup: run <code>supabase/schema.sql</code>, then <code>supabase/v2_features.sql</code>, then set SUPABASE_URL and SUPABASE_ANON_KEY (see README).</p></div>');
  }
  /* Ensures a signed-in user; otherwise shows the sign-in form and continues after it succeeds. */
  function gate(root, title, icon, next) {
    TM.Online.ready().then(function () {
      if (TM.Online.user()) return next();
      signInForm(root, title, icon, next);
    }).catch(function (e) { setup(root, title, icon, '<div class="panel"><p>' + esc(e.message) + '</p></div>'); });
  }
  function signInForm(root, title, icon, next) {
    setup(root, title, icon, '<div class="panel" style="max-width:520px"><h2>' + I('right-to-bracket') + ' Sign in</h2>' +
      '<p class="muted small">Use an online account. Your player name is shown to other players.</p>' +
      '<label class="f">E-mail<input type="email" id="si-e" autocomplete="email"></label>' +
      '<label class="f" style="margin-top:8px">Password (at least 8 characters)<input type="password" id="si-p" autocomplete="current-password"></label>' +
      '<div class="row" style="margin-top:14px"><button class="btn primary" id="si-in">Sign in</button><button class="btn" id="si-up">Create account</button><button class="btn" id="si-g">Continue with Google</button></div>' +
      '<p class="small muted" id="si-msg"></p></div>');
    $('#si-g', root).onclick = function () { TM.Online.signInGoogle().catch(err); };
    function v() { return { e: $('#si-e', root).value.trim(), p: $('#si-p', root).value }; }
    $('#si-in', root).onclick = function () { var x = v(); TM.Online.signIn(x.e, x.p).then(function () { next(); }).catch(err); };
    $('#si-up', root).onclick = function () {
      var x = v(); if (x.p.length < 8) { $('#si-msg', root).textContent = 'Password must be at least 8 characters.'; return; }
      TM.Online.signUp(x.e, x.p, ((TM.Store.player() || {}).name || 'Player').slice(0, 20)).then(function (r) {
        if (r.needsConfirm) $('#si-msg', root).textContent = 'Check your e-mail to confirm the account, then sign in.'; else next();
      }).catch(err);
    };
  }
  function when(iso) { return iso ? new Date(iso).toLocaleString() : 'no deadline'; }
  /* Sends a finished run to the server after the results screen is drawn; shows the outcome in element `elId`. */
  function sendLater(fn, elId, what) {
    setTimeout(function () {
      var el = document.getElementById(elId);
      fn().then(function (r) { if (el) el.innerHTML = I('check') + '<span><b>' + esc(what) + ' saved.</b> Your best so far: ' + r.best + ' WPM.</span>'; })
        .catch(function (e) { if (el) el.innerHTML = I('triangle-exclamation') + '<span><b>Not saved:</b> ' + esc(e.message) + '</span>'; });
    }, 0);
  }

  /* ================= GLOBAL TOURNAMENTS ================= */
  function tournamentCfg(t) {
    return { mode: 'tournament', title: 'Tournament · ' + t.title, icon: 'trophy', text: t.text, difficulty: 'intermediate', photo: 'assets/img/earth-night.jpg',
      backTo: 'tournaments', sub: 'Official run. The server checks this result.',
      onFirstKey: function () { var c = this; c.attempt = TM.Online.attemptStart('tournament', t.id); c.attempt.catch(function () {}); },
      onResults: function (d) {
        var run = this.attempt; this.attempt = null; this.started = false;
        sendLater(function () { return Promise.resolve(run).then(function (id) { d.t.attempt = id; return TM.Online.tournamentSubmit(t.id, d.t); }); }, 'tn-status', 'Tournament result');
        return '<div class="banner" id="tn-status">' + I('hands') + '<span>Sending your result to the server…</span></div>';
      } };
  }
  function showBoard(t) {
    TM.Online.tournamentBoard(t.id).then(function (rows) {
      var table = rows.length ? '<table class="t"><tr><th>#</th><th>Player</th><th>WPM</th><th>Accuracy</th></tr>' + rows.map(function (r) {
        return '<tr' + (r.me ? ' style="font-weight:700"' : '') + '><td>' + r.rank + '</td><td>' + esc(r.name) + (r.me ? ' (you)' : '') + '</td><td>' + r.wpm + '</td><td>' + r.acc + '%</td></tr>';
      }).join('') + '</table>' : '<p class="muted">No results yet.</p>';
      TM.modal('<h2>' + I('ranking-star') + ' ' + esc(t.title) + '</h2><p class="small muted">Only the best result of each player counts.</p>' + table +
        '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-close>Close</button></div>');
    }).catch(err);
  }
  function loadSeason(root) {
    var box = $('#tn-season', root);
    TM.Online.seasonBoard(null).then(function (rows) {
      var d = new Date(), day = (d.getUTCDay() + 6) % 7, lastMon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day - 7)).toISOString().slice(0, 10);
      box.innerHTML = (rows.length ? '<table class="t"><tr><th>#</th><th>Player</th><th>XP this week</th></tr>' + rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + r.xp + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">No points yet this week.</p>') +
        '<p class="small muted">Weeks start on Monday (UTC on the server). Points are XP from valid, checked games.</p>' +
        '<button class="btn sm" id="tn-close">' + I('trophy') + ' Settle last week’s season</button><p class="small muted" id="tn-close-msg"></p>';
      $('#tn-close', box).onclick = function () {
        TM.Online.seasonClose(lastMon).then(function (r) {
          $('#tn-close-msg', box).textContent = r.closed ? (r.winner ? 'You won last week: +' + r.coins + ' coins.' : 'Last week is settled.') : r.reason;
        }).catch(err);
      };
    }).catch(err);
  }
  function showTournaments(root) {
    setup(root, 'Global Tournaments', 'trophy', '<p class="muted">Official races with a set text and a fixed time window. The text appears when the window opens, and the server checks every result.</p>' +
      '<div id="tn-list"><p class="muted">Loading…</p></div>' +
      '<div class="panel" style="margin-top:16px"><h2>' + I('calendar-day') + ' Weekly season (online)</h2><div id="tn-season"><p class="muted">Loading…</p></div></div>');
    TM.Online.tournamentList().then(function (list) {
      $('#tn-list', root).innerHTML = list.length ? list.map(function (t, i) {
        var badge = t.state === 'live' ? '<span class="badge" style="color:var(--good)">Live now</span>' : t.state === 'upcoming' ? '<span class="badge">Starts ' + esc(when(t.starts_at)) + '</span>' : '<span class="badge muted">Ended</span>';
        return '<div class="panel" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><div><h2 style="margin:0">' + esc(t.title) + '</h2><small class="muted">' + t.entries + ' players · ' + badge + '</small></div>' +
          '<div class="row">' + (t.state === 'live' ? '<button class="btn sm primary" data-play="' + i + '">' + I('play') + ' Play now</button>' : '') +
          '<button class="btn sm" data-board="' + i + '">' + I('ranking-star') + ' Board</button></div></div>' +
          (t.mine != null ? '<p class="small">Your best: <b>' + t.mine + ' WPM</b></p>' : '') + '</div>';
      }).join('') : '<p class="muted">No tournaments scheduled yet.</p>';
      $$('[data-play]', root).forEach(function (b) { b.onclick = function () { TM.Run.start(tournamentCfg(list[Number(b.getAttribute('data-play'))])); }; });
      $$('[data-board]', root).forEach(function (b) { b.onclick = function () { showBoard(list[Number(b.getAttribute('data-board'))]); }; });
    }).catch(err);
    loadSeason(root);
  }
  TM.register('tournaments', function (root) {
    if (!on()) return notConfigured(root, 'Global Tournaments', 'trophy');
    gate(root, 'Global Tournaments', 'trophy', function () { showTournaments(root); });
  });

  /* ================= CLASSROOM ================= */
  function assignmentCfg(a) {
    return { mode: 'assignment', title: 'Assignment · ' + a.title, icon: 'pen', text: a.text, difficulty: 'intermediate', photo: 'assets/img/park.jpg',
      backTo: 'classes', sub: 'Class assignment. The server checks this result.',
      onFirstKey: function () { var c = this; c.attempt = TM.Online.attemptStart('assignment', a.id); c.attempt.catch(function () {}); },
      onResults: function (d) {
        var run = this.attempt; this.attempt = null; this.started = false;
        sendLater(function () { return Promise.resolve(run).then(function (id) { d.t.attempt = id; return TM.Online.assignmentSubmit(a.id, d.t); }); }, 'as-status', 'Assignment result');
        return '<div class="banner" id="as-status">' + I('hands') + '<span>Sending your result to the server…</span></div>';
      } };
  }
  function showClasses(root) {
    setup(root, 'Classroom', 'users', '<div class="grid g2"><div class="panel"><h2>' + I('plus') + ' Create a class (teacher)</h2>' +
      '<div class="row"><input id="cl-n" maxlength="40" placeholder="Class name"><button class="btn primary" id="cl-make">Create</button></div></div>' +
      '<div class="panel"><h2>' + I('user-plus') + ' Join a class (student)</h2><div class="row"><input id="cl-c" maxlength="6" placeholder="Class code" style="text-transform:uppercase"><button class="btn primary" id="cl-join">Join</button></div></div></div>' +
      '<div class="panel" style="margin-top:16px"><h2>My classes</h2><div id="cl-list"><p class="muted">Loading…</p></div></div>');
    function reload() {
      TM.Online.classList().then(function (list) {
        $('#cl-list', root).innerHTML = list.length ? list.map(function (c) {
          return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + esc(c.name) + '</b> <span class="badge">' + (c.role === 'teacher' ? 'Teacher · code ' + esc(c.code) : 'Student') + '</span></span>' +
            '<button class="btn sm primary" data-open="' + c.id + '">' + I('arrow-left') + ' Open</button></div>';
        }).join('') : '<p class="muted">No classes yet.</p>';
        $$('[data-open]', root).forEach(function (b) { b.onclick = function () { TM.go('classes', { id: b.getAttribute('data-open') }); }; });
      }).catch(err);
    }
    reload();
    $('#cl-make', root).onclick = function () {
      var n = TM.valid.text($('#cl-n', root).value, 1, 40); if (!n) return TM.toast('Give the class a name.', 'bad');
      TM.Online.classCreate(n).then(function (r) { TM.toast(I('check') + ' Class created. Students join with code ' + esc(r.code), 'good', 6000); reload(); }).catch(err);
    };
    $('#cl-join', root).onclick = function () {
      TM.Online.classJoin($('#cl-c', root).value.trim().toUpperCase()).then(function (r) { TM.toast(I('check') + ' You joined ' + esc(r.name), 'good'); reload(); }).catch(err);
    };
  }
  function showClass(root, id) {
    TM.Online.classDetail(id).then(function (c) {
      var members = c.members.length ? '<table class="t"><tr><th>Student</th><th>Assignments done</th><th>Best WPM</th></tr>' + c.members.map(function (m) {
        return '<tr><td>' + esc(m.name) + '</td><td>' + m.done + ' / ' + c.assignments.length + '</td><td>' + (m.best_wpm == null ? '—' : m.best_wpm) + '</td></tr>'; }).join('') + '</table>' : '<p class="muted">No students yet.</p>';
      var list = c.assignments.length ? c.assignments.map(function (a, i) {
        var closed = a.due_at && new Date(a.due_at) < new Date();
        return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + esc(a.title) + '</b><br><small class="muted">Due ' + esc(when(a.due_at)) + (a.mine != null ? ' · your best ' + a.mine + ' WPM' : '') + (closed ? ' · closed' : '') + '</small></span>' +
          (c.isTeacher ? '<small class="muted">' + a.done + ' submitted</small>' : '<button class="btn sm primary" data-type="' + i + '"' + (closed ? ' disabled' : '') + '>' + I('play') + ' Type it</button>') + '</div>';
      }).join('') : '<p class="muted">No assignments yet.</p>';
      var form = c.isTeacher ? '<h3 style="margin-top:14px">New assignment</h3><div class="grid g2" style="gap:8px">' +
        '<label class="f">Title<input id="as-t" maxlength="60"></label><label class="f">Due (optional)<input id="as-d" type="datetime-local"></label></div>' +
        '<label class="f" style="margin-top:8px">Text (20–2000 characters)<textarea id="as-x" rows="4" maxlength="2000"></textarea></label>' +
        '<button class="btn primary" id="as-add" style="margin-top:8px">' + I('plus') + ' Add assignment</button>' : '';
      setup(root, c.name, 'users', '<div class="panel">' + (c.isTeacher ? '<p>Join code for students: <b>' + esc(c.code) + '</b></p>' : '<p class="muted small">You are a student in this class.</p>') +
        '<h3>Students</h3>' + members + (c.isTeacher ? '<p><button class="btn sm" id="cl-csv">' + I('file-export') + ' Download report (CSV)</button></p>' : '') + '</div><div class="panel" style="margin-top:16px"><h2>Assignments</h2>' + list + form + '</div>');
      var csvBtn = $('#cl-csv', root);
      if (csvBtn) csvBtn.onclick = function () {
        TM.Online.classReport(id).then(function (rows) {
          if (!rows.length) return TM.toast('No submissions yet.', 'bad');
          TM.download('class-report-' + TM.today() + '.csv', reportCsv(rows), 'text/csv;charset=utf-8');
        }).catch(err);
      };
      $$('[data-type]', root).forEach(function (b) { b.onclick = function () {
        var a = c.assignments[Number(b.getAttribute('data-type'))];
        TM.Online.assignmentGet(a.id).then(function (full) { TM.Run.start(assignmentCfg(full)); }).catch(err);
      }; });
      var add = $('#as-add', root);
      if (add) add.onclick = function () {
        var t = TM.valid.text($('#as-t', root).value, 1, 60), x = $('#as-x', root).value.replace(/\s+/g, ' ').trim(), d = $('#as-d', root).value;
        if (!t) return TM.toast('Give the assignment a title.', 'bad');
        if (x.length < 20) return TM.toast('The text needs at least 20 characters.', 'bad');
        TM.Online.assignmentCreate(id, t, x, d ? new Date(d).toISOString() : null).then(function () { TM.go('classes', { id: id }, { back: true }); }).catch(err);
      };
    }).catch(err);
  }
  TM.register('classes', function (root, prm) {
    if (!on()) return notConfigured(root, 'Classroom', 'users');
    gate(root, 'Classroom', 'users', function () { if (prm && prm.id) showClass(root, prm.id); else showClasses(root); });
  });

  /* ================= FRIENDS ================= */
  function showFriends(root) {
    setup(root, 'Friends', 'circle-user', '<div class="grid g2"><div class="panel"><h2>My friend code</h2><p class="muted small">Give this code to a friend. Only people with it can send you a request.</p><p><b id="fr-code">…</b></p></div>' +
      '<div class="panel"><h2>Add a friend</h2><div class="row"><input id="fr-in" maxlength="8" placeholder="Friend code" style="text-transform:uppercase"><button class="btn primary" id="fr-add">Send request</button></div><p class="small muted" id="fr-msg"></p></div></div>' +
      '<div class="panel" style="margin-top:16px"><h2>Friends</h2><div id="fr-list"><p class="muted">Loading…</p></div></div>' +
      '<div class="panel" style="margin-top:16px"><h2>' + I('flag-checkered') + ' Race invitations</h2><p class="small muted">Friends can invite you to a race room. Accepting opens the room.</p><div id="bi-list"><p class="muted">Loading…</p></div></div>');
    TM.Online.friendCode().then(function (c) { $('#fr-code', root).textContent = c; }).catch(err);
    loadInbox(root);
    function reload() {
      TM.Online.friendList().then(function (list) {
        $('#fr-list', root).innerHTML = list.length ? list.map(function (f, i) {
          var act = f.status === 'pending' ? (f.incoming ? '<button class="btn sm primary" data-acc="' + i + '">Accept</button><button class="btn sm" data-dec="' + i + '">Decline</button>' : '<span class="muted small">Waiting for an answer</span>')
            : '<button class="btn sm" data-inv="' + i + '">' + I('flag-checkered') + ' Invite to race</button><button class="btn sm danger" data-rm="' + i + '">' + I('trash') + ' Remove</button>';
          return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + esc(f.name) + '</b> <small class="muted">· best ' + f.best_wpm + ' WPM · ' + f.games + ' games</small></span><span class="row">' + act + '</span></div>';
        }).join('') : '<p class="muted">No friends yet.</p>';
        $$('[data-acc]', root).forEach(function (b) { b.onclick = function () { TM.Online.friendRespond(list[+b.getAttribute('data-acc')].id, true).then(reload).catch(err); }; });
        $$('[data-dec]', root).forEach(function (b) { b.onclick = function () { TM.Online.friendRespond(list[+b.getAttribute('data-dec')].id, false).then(reload).catch(err); }; });
        $$('[data-rm]', root).forEach(function (b) { b.onclick = function () { TM.Online.friendRemove(list[+b.getAttribute('data-rm')].id).then(reload).catch(err); }; });
        $$('[data-inv]', root).forEach(function (b) { b.onclick = function () { inviteFriend(list[+b.getAttribute('data-inv')]); }; });
      }).catch(err);
    }
    reload();
    $('#fr-add', root).onclick = function () {
      var code = $('#fr-in', root).value.trim().toUpperCase(); if (code.length !== 8) return TM.toast('Friend codes have 8 characters.', 'bad');
      TM.Online.friendRequest(code).then(function (r) { $('#fr-msg', root).textContent = r.status === 'accepted' ? 'You are now friends.' : 'Request sent.'; $('#fr-in', root).value = ''; reload(); }).catch(err);
    };
  }
  /* Creates a race room, invites the friend, then opens the lobby, which enters the room (see multi.js). */
  function inviteFriend(friend) {
    var text = TM.Texts.sentences('medium', 2).join(' ');
    TM.Online.roomCreate(text).then(function (st) {
      return TM.Online.battleInvite(friend.id, st.code).then(function () {
        TM.toast(I('check') + ' Invitation sent to ' + esc(friend.name) + '.', 'good');
        TM.pendingRoomCode = st.code; TM.go('multi');
      });
    }).catch(err);
  }
  /* Pending invitations: accepting joins the room, then opens the race lobby on it. */
  function loadInbox(root) {
    TM.Online.battleInbox().then(function (list) {
      var el = $('#bi-list', root); if (!el) return;
      el.innerHTML = list.length ? list.map(function (x, i) {
        return '<div class="row" style="justify-content:space-between;margin:8px 0"><span><b>' + esc(x.from) + '</b> invites you to race in room <b style="font-family:var(--mono)">' + esc(x.room) + '</b></span>' +
          '<span class="row"><button class="btn sm primary" data-bacc="' + i + '">Accept</button><button class="btn sm" data-bdec="' + i + '">Decline</button></span></div>';
      }).join('') : '<p class="muted">No invitations right now.</p>';
      $$('[data-bacc]', root).forEach(function (b) { b.onclick = function () {
        var x = list[+b.getAttribute('data-bacc')];
        TM.Online.battleRespond(x.id, true).then(function () { return TM.Online.roomJoin(x.room); }).then(function () {
          TM.pendingRoomCode = x.room; TM.go('multi');
        }).catch(function (e) { err(e); loadInbox(root); });
      }; });
      $$('[data-bdec]', root).forEach(function (b) { b.onclick = function () {
        TM.Online.battleRespond(list[+b.getAttribute('data-bdec')].id, false).then(function () { loadInbox(root); }).catch(err);
      }; });
    }).catch(err);
  }

  /* CSV of the teacher report. Cells starting with = + - @ are prefixed with an apostrophe so spreadsheets do not run them as formulas. */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function reportCsv(rows) {
    var head = ['Student', 'Assignment', 'WPM', 'Accuracy', 'Submitted at'];
    return '\uFEFF' + head.map(csvCell).join(',') + '\r\n' + rows.map(function (r) {
      return [r.student, r.assignment, r.wpm, r.acc, r.submitted_at].map(csvCell).join(',');
    }).join('\r\n') + '\r\n';
  }
  F.reportCsv = reportCsv;

  TM.register('friends', function (root) {
    if (!on()) return notConfigured(root, 'Friends', 'circle-user');
    gate(root, 'Friends', 'circle-user', function () { showFriends(root); });
  });

  /* ================= SPECTATE A RACE (read only) ================= */
  function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }
  function drawRoom(root, r) {
    var len = r.length || 1;
    $('#sp-view', root).innerHTML = '<div class="panel"><h2>Room ' + esc(r.code) + ' · ' + esc(r.status) + '</h2>' +
      (r.players.length ? r.players.map(function (p) {
        var pct = Math.min(100, Math.round((p.correct || 0) / len * 100));
        return '<div class="lane"><div class="row" style="justify-content:space-between"><b>' + esc(p.name) + '</b><span>' + (p.done ? 'finished · ' : '') + (p.wpm || 0) + ' WPM · ' + (p.errors || 0) + ' mistakes</span></div>' +
          '<div class="bar" style="height:14px"><i style="width:' + pct + '%"></i></div></div>';
      }).join('') : '<p class="muted">No players yet.</p>') + '<p class="small muted">Refreshes every 1.5 seconds. You cannot change anything here.</p></div>';
  }
  function watch(root, code) {
    stopPoll();
    function tick() {
      TM.Online.roomSpectate(code).then(function (r) { drawRoom(root, r); }).catch(function (e) { stopPoll(); err(e); });
    }
    tick(); poll = setInterval(tick, 1500);
  }
  function showSpectate(root, code) {
    setup(root, 'Spectate a race', 'eye', '<div class="panel"><div class="row"><input id="sp-c" maxlength="5" placeholder="Room code" style="text-transform:uppercase" value="' + esc(code || '') + '"><button class="btn primary" id="sp-go">Watch</button></div>' +
      '<p class="small muted">Read-only. Enter the 5-letter code of a race room.</p></div><div id="sp-view" style="margin-top:16px"></div>');
    $('#sp-go', root).onclick = function () {
      var c = $('#sp-c', root).value.trim().toUpperCase(); if (c.length !== 5) return TM.toast('Room codes have 5 letters.', 'bad');
      watch(root, c);
    };
    if (code) watch(root, String(code).toUpperCase());
  }
  TM.register('spectate', function (root, prm) {
    if (!on()) return notConfigured(root, 'Spectate a race', 'eye');
    gate(root, 'Spectate a race', 'eye', function () { showSpectate(root, prm && prm.code); });
    return { cleanup: stopPoll };
  });

  F.social = { tournamentCfg: tournamentCfg, assignmentCfg: assignmentCfg };
})(window.TM);
