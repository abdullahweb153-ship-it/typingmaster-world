/* Browser shortcut deterrents. These are best-effort only; application security is enforced by the server. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var lastDevtoolsRefresh = 0;

  function isCtrlOrMeta(e) { return e.ctrlKey || e.metaKey; }

  document.addEventListener('keydown', function (e) {
    var key = String(e.key || '').toLowerCase();
    var devtoolsCombo = isCtrlOrMeta(e) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c');

    if (e.key === 'F12' || devtoolsCombo || (isCtrlOrMeta(e) && key === 'u')) {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;

      if (isCtrlOrMeta(e) && e.shiftKey && key === 'i') {
        var now = Date.now();
        try {
          var stored = Number(sessionStorage.getItem('tm_security_i_refresh') || 0);
          if (!stored || now - stored >= 2500) {
            sessionStorage.setItem('tm_security_i_refresh', String(now));
            lastDevtoolsRefresh = now;
            location.reload();
          }
        } catch (err) {
          if (!lastDevtoolsRefresh || now - lastDevtoolsRefresh >= 2500) {
            lastDevtoolsRefresh = now;
            location.reload();
          }
        }
      }
    }
  }, true);

  document.addEventListener('contextmenu', function (e) {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
    var finePointer = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)').matches : true;
    if (finePointer) e.preventDefault();
  });
})(window.TM);
