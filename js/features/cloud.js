/* V3: cloud backup of the local player data (one slot per signed-in account, see supabase/v3_features.sql).
   The backup is the same object as the file backup (TM.Store.exportAll). Restoring replaces the local data for the
   players in the backup, so it always asks first. Nothing here is shown as online unless the server answers. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var F = TM.Feat = TM.Feat || {}, $ = TM.$, I = TM.icon, esc = TM.esc;

  function msg(root, html) { var el = $('#cb-msg', root); if (el) el.innerHTML = html; }
  function fail(root) {
    return function (e) { msg(root, I('triangle-exclamation') + ' ' + esc((e && e.message) || 'Request failed.')); };
  }

  /* Client-side encryption: PBKDF2-SHA256 -> AES-256-GCM. The passphrase is never stored or sent.
     `players: {}` keeps the envelope valid for the server's shape check in tm_backup_save. */
  var ITER = 310000;
  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function key(pass, salt) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: ITER }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  F.encryptBackup = function (obj, pass) {
    if (String(pass || '').length < 10) return Promise.reject(new Error('Use a passphrase of at least 10 characters.'));
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return key(pass, salt).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))); })
      .then(function (c) { return { app: 'Typing Master', kind: 'encrypted-backup', version: 1, players: {}, salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(c)) }; });
  };
  /* Unencrypted backups saved by earlier versions are returned unchanged. */
  F.decryptBackup = function (env, pass) {
    if (!env || env.kind !== 'encrypted-backup') return Promise.resolve(env);
    return key(String(pass || ''), unb64(env.salt)).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, k, unb64(env.data)); })
      .then(function (p) { return JSON.parse(new TextDecoder().decode(p)); }, function () { throw new Error('Wrong passphrase, or the backup is damaged.'); });
  };

  function askPass(text, next) {
    var m = TM.modal('<h2>Backup passphrase</h2><p class="small">' + text + '</p><input type="password" id="bk-pass" autocomplete="off">' +
      '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close>Cancel</button><button class="btn primary" id="bk-ok">OK</button></div>');
    m.querySelector('#bk-ok').onclick = function () { var v = m.querySelector('#bk-pass').value; TM.closeModal(); next(v); };
  }
  F.askPass = askPass;
  function bad(e) { TM.toast(esc((e && e.message) || 'Backup failed'), 'bad'); }
  F.downloadBackup = function () {
    askPass('Enter 10+ characters to encrypt the file, or leave empty for an unencrypted file. A forgotten passphrase cannot be recovered.', function (pass) {
      var data = TM.Store.exportAll();
      (pass ? F.encryptBackup(data, pass) : Promise.resolve(data)).then(function (out) {
        TM.download('typing-master-backup-' + TM.today() + '.json', JSON.stringify(out, null, 1));
        TM.toast(I('check') + ' Backup downloaded.', 'good');
      }).catch(bad);
    });
  };
  F.importBackup = function (text, done) {
    function load(data) { TM.Store.importAll(data); TM.applyTheme(); TM.toast(I('check') + ' Backup imported.', 'good'); done(); }
    var obj;
    try { obj = JSON.parse(text); if (!obj || obj.kind !== 'encrypted-backup') return load(obj); } catch (e) { return bad(e); }
    askPass('This backup is encrypted. Enter its passphrase.', function (pass) { F.decryptBackup(obj, pass).then(load).catch(bad); });
  };

  /* Panel markup for the profile screen. */
  F.cloudPanel = function () {
    if (!TM.Online.configured()) {
      return '<p class="muted small">Cloud backup needs the online server. Until it is connected, use <b>Download backup</b> in the Profile page.</p>';
    }
    return '<p class="small muted">Keep one copy of your progress in your account, so a new device can restore it. The file backup above keeps working too.</p>' +
      '<label class="small">Backup passphrase (10+ characters). It cannot be recovered if you forget it.<input type="password" id="cb-pass" autocomplete="off"></label>' +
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
        F.encryptBackup(TM.Store.exportAll(), $('#cb-pass', root).value).then(TM.Online.backupSave).then(function (r) {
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
            return F.decryptBackup(r.data, $('#cb-pass', root).value).then(function (data) {
              TM.Store.importAll(data); TM.applyTheme();
              TM.toast(I('check') + ' Restored from cloud.', 'good');
              TM.go('profile', null, { back: true });
            });
          }).catch(fail(root)).then(function () { load.disabled = false; });
        });
      });
    };
  };
})(window.TM);
