// Small behavior test for js/core/security.js.
// Usage: node tests/security_frontend_test.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const file = path.resolve(__dirname, '../js/core/security.js');
const listeners = {};
const contextListeners = [];
const storage = new Map();
let reloads = 0;
const documentMock = {
  addEventListener: function (type, fn) {
    if (type === 'keydown') listeners[type] = fn;
    if (type === 'contextmenu') contextListeners.push(fn);
  }
};
const windowMock = {
  matchMedia: function () { return { matches: true }; }
};
const sessionStorageMock = {
  getItem: function (key) { return storage.has(key) ? storage.get(key) : null; },
  setItem: function (key, value) { storage.set(key, value); }
};
const context = {
  window: windowMock,
  document: documentMock,
  sessionStorage: sessionStorageMock,
  location: { reload: function () { reloads++; } },
  Date,
  console
};
vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);

function key(event) {
  let prevented = false;
  listeners.keydown(Object.assign({ preventDefault: function () { prevented = true; }, stopPropagation: function () {}, repeat: false, ctrlKey: false, shiftKey: false, metaKey: false }, event));
  return prevented;
}

let pass = 0, fail = 0;
function ok(name, condition) {
  if (condition) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name); }
}

ok('F12 prevented', key({ key: 'F12', keyCode: 123 }));
ok('Ctrl+Shift+I prevented', key({ key: 'I', ctrlKey: true, shiftKey: true }));
ok('Ctrl+Shift+J prevented', key({ key: 'J', ctrlKey: true, shiftKey: true }));
ok('Ctrl+Shift+C prevented', key({ key: 'C', ctrlKey: true, shiftKey: true }));
ok('Ctrl+U prevented', key({ key: 'u', ctrlKey: true }));
ok('Ctrl+Shift+I reloads once', reloads === 1);
ok('immediate repeat cannot loop refresh', key({ key: 'I', ctrlKey: true, shiftKey: true }) && reloads === 1);
let preventedContext = false;
contextListeners[0]({ pointerType: 'mouse', preventDefault: function () { preventedContext = true; } });
ok('desktop context menu prevented', preventedContext);
preventedContext = false;
contextListeners[0]({ pointerType: 'touch', preventDefault: function () { preventedContext = true; } });
ok('mobile touch context menu is not blocked', !preventedContext);

console.log('\nBrowser-deterrent tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
