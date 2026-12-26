/* Certificate design (navy and gold), PNG and PDF download. Used by the game and the admin panel.
   Fixed artwork is assets/img/certificate-bg.svg; every value printed on it comes from the record passed in.
   rec = { id, name, date: 'YYYY-MM-DD', wpm, acc, games, server } */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var W = 1536, H = 1024, SCALE = 2, MIN_ACC = 90, MIN_GAMES = 10;
  var GOLD = '#ffd62e', SERIF = '"TMCrimson", Georgia, serif', SANS = 'Inter, "Segoe UI", sans-serif', SCRIPT = '"TMChorus", "TMCrimson", cursive';
  var ready = null;

  function assets() {
    if (ready) return ready;
    var fonts = [['TMCrimson', 'crimson-text-regular.ttf', {}], ['TMCrimson', 'crimson-text-italic.ttf', { style: 'italic' }], ['TMCrimson', 'crimson-text-bold.ttf', { weight: '700' }],
      ['TMCrimson', 'crimson-text-bold-italic.ttf', { style: 'italic', weight: '700' }], ['TMChorus', 'tex-gyre-chorus.otf', {}]];
    var loads = fonts.map(function (f) {
      return new FontFace(f[0], 'url(assets/fonts/' + f[1] + ')', f[2]).load().then(function (x) { document.fonts.add(x); }).catch(function () { /* system font is used */ });
    });
    loads.push(document.fonts.load('800 70px Inter').catch(function () {}), document.fonts.load('400 17px Inter').catch(function () {}));
    var art = new Promise(function (ok, bad) {
      var img = new Image(); img.onload = function () { ok(img); }; img.onerror = function () { bad(new Error('Could not load the certificate design. Check your connection.')); };
      img.src = 'assets/img/certificate-bg.svg';
    });
    ready = Promise.all([art].concat(loads)).then(function (r) { return r[0]; });
    ready.catch(function () { ready = null; });
    return ready;
  }

  function prettyDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
    return m ? 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m[2] - 1] + ' ' + Number(m[3]) + ', ' + m[1] : String(d || '');
  }
  function verifyUrl(code) { return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'verify.html?code=' + encodeURIComponent(code); }

  /* Draws one line of text, shrinking it until it fits maxWidth. */
  function text(x, s, px, py, size, o) {
    o = o || {};
    var font = function () { x.font = (o.style || '') + ' ' + (o.weight || '') + ' ' + size + 'px ' + (o.family || SERIF); };
    font(); while (o.max && size > 10 && x.measureText(s).width > o.max) { size--; font(); }
    x.fillStyle = o.color || '#fff'; x.textAlign = o.align || 'center'; x.fillText(s, px, py);
  }
  /* A centred sentence; parts given as [text] are printed in gold bold. */
  function rich(x, parts, cx, y) {
    var size = 33, width;
    function font(p) { x.font = 'italic ' + (Array.isArray(p) ? '700 ' : '400 ') + size + 'px ' + SERIF; }
    function measure() { return parts.reduce(function (a, p) { font(p); return a + x.measureText(String(p)).width; }, 0); }
    while ((width = measure()) > 1150 && size > 18) size--;
    var at = cx - width / 2; x.textAlign = 'left';
    parts.forEach(function (p) { font(p); x.fillStyle = Array.isArray(p) ? GOLD : '#fff'; x.fillText(String(p), at + (Array.isArray(p) ? 3 : 0), y); at += x.measureText(String(p)).width + (Array.isArray(p) ? 6 : 0); });
  }

  function paint(art, rec) {
    var cv = document.createElement('canvas'); cv.width = W * SCALE; cv.height = H * SCALE;
    var x = cv.getContext('2d'); x.scale(SCALE, SCALE); x.drawImage(art, 0, 0, W, H); x.textBaseline = 'alphabetic';
    var games = rec.games == null ? null : String(rec.games), gamesText = games || String(MIN_GAMES);
    var gold = x.createLinearGradient(110, 220, 230, 310); gold.addColorStop(0, '#ffe58a'); gold.addColorStop(1, '#d9a22b');
    var bold = { weight: '700' }, ital = { style: 'italic' };

    text(x, 'Typing', 169, 263, 39, { weight: '700', color: gold }); text(x, 'Master', 169, 300, 39, { weight: '700', color: gold });
    text(x, 'Typing', 664, 108, 70, { family: SANS, style: 'italic', weight: '800', align: 'left', max: 260 });
    var after = 664 + x.measureText('Typing').width + 18;
    text(x, 'Master', after, 108, 70, { family: SANS, style: 'italic', weight: '800', align: 'left', color: GOLD, max: 240 });
    text(x, 'Type  •  Learn  •  Achieve', 810, 156, 29, ital);
    text(x, 'Certificate of Achievement', 808, 273, 66, { weight: '700', color: '#08132f', max: 790 });
    text(x, 'This certificate is proudly presented to', 788, 344, 34, ital);
    text(x, String(rec.name), 772, 448, 92, { family: SCRIPT, max: 860 });

    rich(x, ['for successfully completing ', games ? '' : 'at least ', [gamesText], ' typing games with ', [MIN_ACC + '%+'], ' accuracy'], 772, 539);
    rich(x, ['and reaching ', [rec.wpm], ' words per minute (WPM) at ', [rec.acc + '%'], ' average accuracy.'], 772, 583);
    [[483, 'Games Completed', games || MIN_GAMES + '+'], [857, 'Your WPM', String(rec.wpm)], [1190, 'Accuracy', rec.acc + '%']].forEach(function (s) {
      text(x, s[1], s[0], 659, 27, { max: 210 }); text(x, s[2], s[0], 714, 50, { weight: '700', color: GOLD, max: 200 });
    });

    text(x, 'Issue Date:', 222, 794, 25, { align: 'left' }); text(x, prettyDate(rec.date), 222, 829, 27, { weight: '700', align: 'left', max: 300 });
    text(x, 'Certificate ID', 769, 801, 24); text(x, String(rec.id), 769, 840, 28, { weight: '700', color: GOLD, max: 260 });

    /* QR and link only for certificates the server issued: a device-only record cannot be verified. */
    if (rec.server) {
      var url = verifyUrl(rec.id), m = TM.QR.encode(url), n = m.length + 8, cell = Math.floor(116 * SCALE / n) / SCALE, side = cell * n, left = 1150 - side, top = 814 - side / 2;
      x.fillStyle = '#fff'; x.fillRect(left, top, side, side); x.fillStyle = '#000';
      m.forEach(function (row, r) { row.forEach(function (on, c) { if (on) x.fillRect(left + (c + 4) * cell, top + (r + 4) * cell, cell, cell); }); });
      text(x, 'Verify Online:', 1180, 797, 22, { align: 'left' });
      text(x, url.split('?')[0], 1180, 828, 18, { color: GOLD, align: 'left', max: 300 });
      text(x, 'and enter the Certificate ID', 1180, 852, 16, { style: 'italic', align: 'left' });
    } else {
      text(x, 'Recorded on this device', 1215, 805, 24, { max: 320 }); text(x, 'Not verifiable online', 1215, 836, 20, { style: 'italic', color: GOLD });
    }

    text(x, 'Project Team', 261, 955, 25, bold); text(x, 'Typing Master', 261, 980, 21, { weight: '700', color: GOLD });
    text(x, 'KEEP TYPING   •   KEEP LEARNING   •   KEEP GROWING', 768, 957, 17, { family: SANS, max: 560 });
    text(x, 'Typing Master', 1330, 969, 23, { weight: '700', style: 'italic', color: GOLD });
    text(x, 'A Smarter Way to Learn Typing', 1328, 988, 14, ital);
    return cv;
  }

  /* One-page PDF holding the certificate as a JPEG. */
  function pdfBlob(cv) {
    var bin = atob(cv.toDataURL('image/jpeg', 0.93).split(',')[1]), jpg = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) jpg[i] = bin.charCodeAt(i);
    var enc = new TextEncoder(), parts = [], size = 0, offsets = [];
    function add(s) { var b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); size += b.length; }
    function obj(n, body) { offsets[n] = size; add(n + ' 0 obj\n' + body + '\nendobj\n'); }
    var draw = 'q 864 0 0 576 0 0 cm /Im0 Do Q';
    add('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 864 576] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    offsets[4] = size;
    add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
    add(jpg); add('\nendstream\nendobj\n');
    obj(5, '<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream');
    var xref = size;
    add('xref\n0 6\n0000000000 65535 f \n' + offsets.slice(1).map(function (o) { return ('000000000' + o).slice(-10) + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function save(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function render(rec) { return assets().then(function (art) { return paint(art, rec); }); }
  function download(rec, format) {
    return render(rec).then(function (cv) {
      var name = 'certificate-' + rec.id + '.' + (format === 'pdf' ? 'pdf' : 'png');
      if (format === 'pdf') return save(pdfBlob(cv), name);
      return new Promise(function (ok) { cv.toBlob(function (b) { save(b, name); ok(); }, 'image/png'); });
    });
  }
  TM.Certificate = { render: render, download: download, verifyUrl: verifyUrl };
})(window.TM);
