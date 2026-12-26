/* On-screen QWERTY keyboard with finger colours + two animated hands.
   - highlight(ch): shows the next key, the Shift key if needed, and the finger that should press it.
   - flash(ch, ok): short green / red feedback on the pressed key and a finger "tap".
   - Works as a virtual keyboard on touch screens (tap keys to type). */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var ROWS = [
    [['`', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+'], ['Backspace', '', 2]],
    [['Tab', '', 1.5], ['q'], ['w'], ['e'], ['r'], ['t'], ['y'], ['u'], ['i'], ['o'], ['p'], ['[', '{'], [']', '}'], ['\\', '|', 1.5]],
    [['Caps', '', 1.8], ['a'], ['s'], ['d'], ['f'], ['g'], ['h'], ['j'], ['k'], ['l'], [';', ':'], ['\'', '"'], ['Enter', '', 2.2]],
    [['ShiftL', '', 2.4], ['z'], ['x'], ['c'], ['v'], ['b'], ['n'], ['m'], [',', '<'], ['.', '>'], ['/', '?'], ['ShiftR', '', 2.6]],
    [[' ', '', 7]]
  ];
  var COLORS = { lp: '#f472b6', lr: '#fbbf24', lm: '#34d399', li: '#60a5fa', ri: '#a78bfa', rm: '#34d399', rr: '#fbbf24', rp: '#f472b6', th: '#94a3b8' };
  TM.FINGER_COLORS = COLORS;
  var LABEL = { Backspace: '⌫', Tab: 'Tab', Caps: 'Caps', Enter: 'Enter', ShiftL: 'Shift', ShiftR: 'Shift', ' ': 'Space' };
  var SPECIAL_FINGER = { Tab: 'lp', Caps: 'lp', ShiftL: 'lp', ShiftR: 'rp', Enter: 'rp', Backspace: 'rp' };

  function keyFinger(k) { return SPECIAL_FINGER[k] || TM.fingerFor(k) || 'th'; }

  /* Urdu phonetic layout: English key -> Urdu character. Used for the key labels AND for typing. */
  var URDU = {}, FROM = {};
  [['qwertyuiop', 'قوعرتےءیہپ'], ['QWERTYUIOP', '\u0652ؤ\u0670ڑٹ\u064Eئ\u0650ۃ\u064F'],
    ['asdfghjkl', 'اسدفگحجکل'], ['ASDFGHJKL', 'آصڈ\u0651غھضخ\u064B'],
    ['zxcvbnm', 'زشچطبنم'], ['ZXCVBNM', 'ذژثظۓںۂ'],
    ['1234567890', '۱۲۳۴۵۶۷۸۹۰'], [',.;?', '،۔؛؟']].forEach(function (pair) {
    pair[0].split('').forEach(function (c, i) { URDU[c] = pair[1].charAt(i); FROM[pair[1].charAt(i)] = c; });
  });
  TM.URDU_MAP = URDU;
  /* Characters that are not in the map (space, or input from a device Urdu keyboard) pass through unchanged. */
  TM.toUrdu = function (ch) { return URDU.hasOwnProperty(ch) ? URDU[ch] : ch; };

  function urduLabels(base, sh) {
    var up = /[a-z]/.test(base) ? base.toUpperCase() : sh, a = URDU[base], b = URDU[up];
    /* combining marks need a carrier circle to be readable */
    function show(c) { return /[\u064B-\u0652\u0670]/.test(c) ? '\u25CC' + c : c; }
    return (a ? '<span class="ur" lang="ur">' + show(a) + '</span>' : '') + (b ? '<span class="ur-s" lang="ur">' + show(b) + '</span>' : '');
  }

  function handsSvg() {
    // Simple stylised hands. Finger order left: pinky→index, then thumb; right: thumb, then index→pinky.
    var L = [['lp', 92, 118, 34, 86], ['lr', 140, 88, 36, 112], ['lm', 190, 74, 38, 126], ['li', 240, 90, 38, 112]];
    var Rr = [['ri', 722, 90, 38, 112], ['rm', 772, 74, 38, 126], ['rr', 824, 88, 36, 112], ['rp', 874, 118, 34, 86]];
    function finger(f) {
      return '<g class="fg" data-f="' + f[0] + '"><rect x="' + f[1] + '" y="' + f[2] + '" width="' + f[3] + '" height="' + f[4] + '" rx="' + (f[3] / 2) + '" fill="' + COLORS[f[0]] + '"/>' +
        '<rect class="nail" x="' + (f[1] + 7) + '" y="' + (f[2] + 6) + '" width="' + (f[3] - 14) + '" height="16" rx="7"/></g>';
    }
    return '<svg class="hands" viewBox="0 0 1000 300" aria-hidden="true">' +
      '<path class="palm" d="M80 190 Q78 150 120 150 L280 150 Q312 150 318 190 L330 270 Q330 300 300 300 L110 300 Q80 300 80 270 Z"/>' +
      '<path class="palm" d="M920 190 Q922 150 880 150 L720 150 Q688 150 682 190 L670 270 Q670 300 700 300 L890 300 Q920 300 920 270 Z"/>' +
      L.map(finger).join('') + Rr.map(finger).join('') +
      '<g class="fg" data-f="th"><rect x="300" y="170" width="44" height="100" rx="22" transform="rotate(-38 322 220)" fill="' + COLORS.th + '"/>' +
      '<rect x="656" y="170" width="44" height="100" rx="22" transform="rotate(38 678 220)" fill="' + COLORS.th + '"/></g></svg>';
  }

  function Keyboard(root, opts) {
    this.root = root; this.opts = opts || {}; this.shift = false; this.render();
  }
  Keyboard.prototype.render = function () {
    var self = this, s = TM.settings(), p = TM.Store.player();
    var html = '<div class="kb kb-' + (p ? p.equip.keyboard : 'classic') + (self.opts.urdu ? ' kb-urdu' : '') + '">' + ROWS.map(function (row) {
      return '<div class="kb-row">' + row.map(function (k) {
        var base = k[0], sh = k[1] || '', w = k[2] || 1, f = keyFinger(base), lab = LABEL[base] || (base.length === 1 ? base.toUpperCase() : base);
        return '<button type="button" class="key' + (LABEL[base] ? ' mod' : '') + '" data-k="' + TM.esc(base) + '" data-s="' + TM.esc(sh) + '" data-f="' + f + '" style="flex:' + w + ';--fc:' + COLORS[f] + '" tabindex="-1">' +
          (sh && base.length === 1 && !/[a-z]/.test(base) ? '<small>' + TM.esc(sh) + '</small>' : '') + '<span>' + TM.esc(lab) + '</span>' + (self.opts.urdu && !LABEL[base] ? urduLabels(base, sh) : '') + '</button>';
      }).join('') + '</div>';
    }).join('') + '</div>' + (this.opts.hands !== false && s.showHands ? handsSvg() : '') +
      (this.opts.legend ? '<div class="fleg">' + Object.keys(TM.FINGERS).map(function (f) { return '<span><i style="background:' + COLORS[f] + '"></i>' + TM.FINGERS[f] + '</span>'; }).join('') + '</div>' : '');
    this.root.innerHTML = html;
    TM.$$('.key', this.root).forEach(function (b) {
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); self.virtual(b.getAttribute('data-k')); });
    });
  };
  Keyboard.prototype.virtual = function (k) {
    if (!this.opts.onKey) return;
    if (k === 'ShiftL' || k === 'ShiftR' || k === 'Caps') { this.shift = !this.shift; this.root.classList.toggle('shifted', this.shift); return; }
    if (k === 'Backspace') return this.opts.onKey({ back: true });
    if (k === 'Tab' || k === 'Enter') return;
    var el = this.root.querySelector('.key[data-k="' + (k === '"' ? '\\"' : k.replace(/\\/g, '\\\\')) + '"]'), ch = k;
    if (this.shift && el) { ch = el.getAttribute('data-s') || (k.length === 1 ? k.toUpperCase() : k); this.shift = false; this.root.classList.remove('shifted'); }
    this.opts.onKey({ ch: ch });
  };
  /* In Urdu mode, find the physical (English) key that produces an Urdu character. */
  Keyboard.prototype.toKey = function (ch) { return this.opts.urdu && FROM.hasOwnProperty(ch) ? FROM[ch] : ch; };
  Keyboard.prototype.keyEl = function (ch) {
    ch = this.toKey(ch);
    if (!ch) return null; var lower = ch.length === 1 && /[A-Z]/.test(ch) ? ch.toLowerCase() : ch, sel;
    TM.$$('.key', this.root).some(function (b) { if (b.getAttribute('data-k') === lower || (b.getAttribute('data-s') === ch && ch !== '')) { sel = b; return true; } return false; });
    return sel || null;
  };
  Keyboard.prototype.highlight = function (ch) {
    TM.$$('.key.next, .key.next-shift', this.root).forEach(function (b) { b.classList.remove('next', 'next-shift'); });
    TM.$$('.fg.active', this.root).forEach(function (g) { g.classList.remove('active'); });
    if (!ch) return null;
    ch = this.toKey(ch);
    var el = this.keyEl(ch), f = TM.fingerFor(ch) || 'th';
    if (el) el.classList.add('next');
    var fg = this.root.querySelector('.fg[data-f="' + f + '"]'); if (fg) fg.classList.add('active');
    if (TM.needsShift(ch)) {
      var side = TM.shiftSide(ch), sk = this.root.querySelector('.key[data-k="Shift' + (side === 'left' ? 'L' : 'R') + '"]'); if (sk) sk.classList.add('next-shift');
      var sf = this.root.querySelector('.fg[data-f="' + (side === 'left' ? 'lp' : 'rp') + '"]'); if (sf) sf.classList.add('active');
    }
    return f;
  };
  Keyboard.prototype.flash = function (ch, ok) {
    var el = this.keyEl(ch); if (!el) return; var c = ok ? 'hit' : 'miss';
    el.classList.remove('hit', 'miss'); void el.offsetWidth; el.classList.add(c);
    var f = TM.fingerFor(this.toKey(ch)) || 'th', fg = this.root.querySelector('.fg[data-f="' + f + '"]');
    if (fg) { fg.classList.remove('tap'); void fg.getBBox; fg.classList.add('tap'); setTimeout(function () { fg.classList.remove('tap'); }, 160); }
  };
  TM.Keyboard = Keyboard;
})(window.TM);
