/* Small QR code encoder (byte mode, error correction M, versions 1-10, up to 213 bytes). No dependencies. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  /* per version: EC bytes per block, blocks, data bytes per block, longer blocks (one data byte more) */
  var T = [[10,1,16,0],[16,1,28,0],[26,1,44,0],[18,2,32,0],[24,2,43,0],[16,4,27,0],[18,4,31,0],[22,2,38,2],[22,3,36,2],[26,4,43,1]];
  var ALIGN = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
  function mul(a, b) { var r = 0; for (var i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11d); r ^= ((b >>> i) & 1) * a; } return r; }
  function ecc(data, n) {
    var g = [], root = 1, i, j;
    for (i = 0; i < n - 1; i++) g.push(0);
    g.push(1);
    for (i = 0; i < n; i++) { for (j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1]; } root = mul(root, 2); }
    var r = g.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); g.forEach(function (c, k) { r[k] ^= mul(c, f); }); });
    return r;
  }
  /* Returns a square array of booleans (true = dark), without the quiet zone. */
  function encode(text) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(text)), v, t, cap;
    for (v = 1; v <= 10; v++) { t = T[v - 1]; cap = t[1] * t[2] + t[3] * (t[2] + 1); if (bytes.length <= cap - (v < 10 ? 2 : 3)) break; }
    if (v > 10) throw new Error('Text is too long for a QR code.');
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    for (var pad = 0xec; bits.length < cap * 8; pad ^= 0xfd) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    var blocks = [], checks = [], at = 0, total = t[1] + t[3];
    for (var b = 0; b < total; b++) { var len = t[2] + (b >= t[1] ? 1 : 0), d = data.slice(at, at + len); at += len; blocks.push(d); checks.push(ecc(d, t[0])); }
    var out = [];
    for (i = 0; i <= t[2]; i++) blocks.forEach(function (d) { if (i < d.length) out.push(d[i]); });
    for (i = 0; i < t[0]; i++) checks.forEach(function (e) { out.push(e[i]); });

    var n = 17 + 4 * v, m = [], fixed = [], x, y;
    for (y = 0; y < n; y++) { m.push(new Array(n).fill(false)); fixed.push(new Array(n).fill(false)); }
    function set(px, py, dark) { if (px >= 0 && py >= 0 && px < n && py < n) { m[py][px] = !!dark; fixed[py][px] = true; } }
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var r = Math.max(Math.abs(dx), Math.abs(dy)); set(c[0] + dx, c[1] + dy, r !== 2 && r !== 4); }
    });
    var al = ALIGN[v - 1], last = al.length - 1;
    al.forEach(function (ay, i1) { al.forEach(function (ax, i2) {
      if ((i1 === 0 && i2 === 0) || (i1 === 0 && i2 === last) || (i1 === last && i2 === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    /* format information: level M, mask 0 */
    var rem = 0; for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var fmt = rem ^ 0x5412;
    function fb(k) { return (fmt >>> k) & 1; }
    for (i = 0; i <= 5; i++) set(8, i, fb(i));
    set(8, 7, fb(6)); set(8, 8, fb(7)); set(7, 8, fb(8));
    for (i = 9; i < 15; i++) set(14 - i, 8, fb(i));
    for (i = 0; i < 8; i++) set(n - 1 - i, 8, fb(i));
    for (i = 8; i < 15; i++) set(8, n - 15 + i, fb(i));
    set(8, n - 8, true);
    if (v >= 7) {
      var vr = v; for (i = 0; i < 12; i++) vr = (vr << 1) ^ ((vr >>> 11) * 0x1f25);
      var ver = (v << 12) | vr;
      for (i = 0; i < 18; i++) { var p = n - 11 + i % 3, q = Math.floor(i / 3); set(p, q, (ver >>> i) & 1); set(q, p, (ver >>> i) & 1); }
    }
    var k = 0;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var s = 0; s < n; s++) for (var j = 0; j < 2; j++) {
        x = right - j; y = ((right + 1) & 2) === 0 ? n - 1 - s : s;
        if (fixed[y][x]) continue;
        var bit = k < out.length * 8 ? (out[k >>> 3] >>> (7 - (k & 7))) & 1 : 0; k++;
        m[y][x] = !!(bit ^ ((x + y) % 2 === 0 ? 1 : 0));
      }
    }
    return m;
  }
  TM.QR = { encode: encode };
})(window.TM);
