# Regression tests: malicious backups, CSP and the published file set.
import os, re, subprocess, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subprocess.run(["node", "scripts/build-config.js"], cwd=ROOT, check=True, capture_output=True)
DIST = os.path.join(ROOT, "dist")
CSP = re.search(r"Content-Security-Policy: (.+)", open(os.path.join(ROOT, "_headers")).read()).group(1)
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header("Content-Security-Policy", CSP); super().end_headers()
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d/" % srv.server_port
res = []
def ok(n, c): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n)
ok("published folder has no SQL, tests, documents or .git", not any(os.path.exists(os.path.join(DIST, x)) for x in ("supabase", "tests", "docs", ".git", "README.md", "scripts", ".env.example")))
EVIL = """() => { const x = 'x" onerror="window.PWNED=1', n = '<img src=x onerror="window.PWNED=2">';
  TM.Store.importAll({app:'Typing Master', kind:'player-backup', profiles:{activeId:'abcdef12', list:[{id:'abcdef12', name:n}]},
    players:{abcdef12:{name:n, avatar:x, coins:n, xp:n}}}); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/tmp/chromium"), args=["--no-sandbox"]); g = b.new_page()
    errs = []; g.on("console", lambda m: errs.append(m.text) if "Content Security Policy" in m.text else None)
    g.goto(base + "index.html"); g.wait_for_timeout(1500); g.evaluate(EVIL)
    d = g.evaluate("TM.Store.player()")
    ok("unsafe avatar removed", d["avatar"] is None)
    ok("markup stripped from names", "<" not in d["name"])
    ok("text in number fields discarded", isinstance(d["coins"], int) and isinstance(d["xp"], int))
    ok("normal picture still accepted", g.evaluate("TM.safeAvatar('data:image/png;base64,iVBORw0KGgo=') !== null"))
    ok("SVG picture refused", g.evaluate("TM.safeAvatar('data:image/svg+xml;base64,PHN2Zz4=') === null"))
    ok("avatar output refuses injected value", "onerror" not in g.evaluate("TM.avatarHtml({name:'a', avatar:'x\" onerror=\"1'})"))
    g.reload(); g.wait_for_timeout(1500)
    for s in ("home", "profile", "settings"): g.evaluate("TM.go('%s')" % s); g.wait_for_timeout(500)
    ok("no script ran from the backup", not g.evaluate("!!window.PWNED"))
    ok("no CSP violations on normal screens", not errs)
    g.evaluate("document.body.insertAdjacentHTML('beforeend', '<img src=nope onerror=\"window.INLINE=1\">')"); g.wait_for_timeout(700)
    ok("CSP blocks injected inline handlers", not g.evaluate("!!window.INLINE"))
    g.goto(base + "admin.html"); g.wait_for_timeout(1200)
    ok("admin page starts under the CSP", g.evaluate("!!(window.TM && TM.Admin)") and "Admin" in g.inner_text("body"))
    b.close()
srv.shutdown()
print("%d passed, %d failed" % (sum(res), len(res) - sum(res)))
