/* V3: cloud backup of the local player data (one slot per signed-in account, see supabase/v3_features.sql).
   The backup is the same object as the file backup (TM.Store.exportAll). Restoring replaces the local data for the
   players in the backup, so it always asks first. Nothing here is shown as online unless the server answers. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var F = TM.Feat, $ = TM.$, I = TM.icon, esc = TM.esc;

  function msg(root, html) { var el = $('#cb-msg', root); if (el) el.innerHTML = html; }
  function fail(root) {
    return function (e) { msg(root, I('triangle-exclamation') + ' ' + esc((e && e.message) || 'Request failed.')); };
  }

  /* Panel markup for the profile screen. */
  F.cloudPanel = function () {
    if (!TM.Online.configured()) {
      return '<p class="muted small">Cloud backup needs the online server. Until it is connected, use <b>Download backup</b> in the Profile page.</p>';
    }
    return '<p class="small muted">Keep one copy of your progress in your account, so a new device can restore it. The file backup above keeps working too.</p>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm primary" id="cb-save">' + I('floppy-disk') + ' Save to cloud</button>' +
      '<button class="btn sm" id="cb-load">' + I('file-import') + ' Restore from cloud</button></div>' +
      '<div id="cb-auth"></div><p class="small" id="cb-msg" role="status"></p>';
  };

  /* Wires the buttons once the panel is in the DOM. Signing in happens inline. */
  F.wireCloud = function (root) {
    var save = $('#cb-save', root), load = $('#cb-load', root);
    if (!save || !load) return;
    function needSignIn(next) {
      TM.Online.ready().then(function () {
        if (TM.Online.user()) return next();
        msg(root, 'Sign in below to use cloud backup.');
        TM.onlineBox($('#cb-auth', root));
        var t = setInterval(function () {
          if (!$('#cb-auth', root)) return clearInterval(t);
          if (TM.Online.user()) { clearInterval(t); $('#cb-auth', root).innerHTML = ''; next(); }
        }, 500);
      }).catch(fail(root));
    }
    save.onclick = function () {
      needSignIn(function () {
        save.disabled = true;
        TM.Online.backupSave(TM.Store.exportAll()).then(function (r) {
          var kb = Math.max(1, Math.round((r.bytes || 0) / 1024));
          msg(root, I('check') + ' Saved to cloud at ' + esc(new Date(r.saved_at).toLocaleString()) + ' (' + kb + ' KB).');
        }).catch(fail(root)).then(function () { save.disabled = false; });
      });
    };
    load.onclick = function () {
      needSignIn(function () {
        TM.confirm('Restore from cloud? This replaces the local progress of every player in the cloud backup on this device.', function () {
          load.disabled = true;
          TM.Online.backupLoad().then(function (r) {
            if (!r || !r.data) return msg(root, 'There is no cloud backup for this account yet.');
            TM.Store.importAll(r.data); TM.applyTheme();
            TM.toast(I('check') + ' Restored from cloud.', 'good');
            TM.go('profile', null, { back: true });
          }).catch(fail(root)).then(function () { load.disabled = false; });
        });
      });
    };
  };
})(window.TM);
