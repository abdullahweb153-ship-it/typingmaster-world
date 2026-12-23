# Urdu/RTL, mobile width and encrypted backup files in a real browser. CHROME=/path overrides the browser.
import os, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
res = []
def check(name, ok): res.append(ok); print(('PASS ' if ok else 'FAIL ') + name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--disable-gpu', '--no-zygote'])
    pg = b.new_page(viewport={'width': 375, 'height': 740}, service_workers='block', bypass_csp=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:%d/index.html' % srv.server_port); pg.wait_for_timeout(5000); print(errs, pg.evaluate('[typeof window.TM, window.TM && Object.keys(TM.Feat||{}).join()]'))
    wide = lambda: pg.evaluate('document.documentElement.scrollWidth - innerWidth')
    check('mobile 375px English: no sideways scroll', wide() <= 0)
    pg.evaluate("TM.Feat.saveA11y(Object.assign(TM.Feat.a11y(), {language:'ur'})); TM.go('settings')")
    pg.wait_for_timeout(500)
    check('Urdu sets dir=rtl and lang=ur', pg.evaluate("document.documentElement.dir + document.documentElement.lang") == 'rtlur')
    check('mobile 375px Urdu settings: no sideways scroll', wide() <= 0)
    def download(pw):
        pg.evaluate('TM.Feat.downloadBackup()'); pg.fill('#bk-pass', pw)
        with pg.expect_download() as d: pg.click('#bk-ok')
        return open(d.value.path(), encoding='utf-8').read()
    enc = download('correct horse battery')
    check('downloaded file is encrypted', json.loads(enc)['kind'] == 'encrypted-backup' and json.loads(enc)['players'] == {})
    check('empty passphrase keeps plain format', json.loads(download(''))['kind'] == 'player-backup')
    def load(pw):
        pg.evaluate("t => { window.ok = false; TM.Feat.importBackup(t, () => window.ok = true) }", enc)
        pg.fill('#bk-pass', pw); pg.click('#bk-ok'); pg.wait_for_timeout(1500); return pg.evaluate('window.ok')
    check('wrong passphrase is refused', load('wrong passphrase') is False)
    check('right passphrase restores', load('correct horse battery') is True)
    check('no page errors', not errs)
    for e in errs: print(e)
    b.close()
print('%d passed, %d failed' % (res.count(True), res.count(False)))
