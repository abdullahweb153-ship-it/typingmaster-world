"""Browser smoke test for the V2 feature screens (profile analytics, custom tests, playlists,
challenges, ghost replay, accessibility) and offline support (service worker).
Run: python3 tests/features_ui_test.py   (needs Python Playwright + Google Chrome)"""
import os, subprocess, time, socket
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
URL = "file://" + ROOT + "/index.html"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def text_of(pg, sel="#r-text"): return pg.evaluate(f"[...document.querySelectorAll('{sel} span')].map(s=>s.textContent).join('')")
def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close(); return port

def launch(p):
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
    return br, br.new_context(viewport={"width": 1366, "height": 900})

with sync_playwright() as p:
    br, ctx = launch(p); pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" and "accounts.google" not in m.text else None)
    pg.goto(URL)
    pg.wait_for_selector("#nm-i"); pg.fill("#nm-i", "Sara"); pg.click("#nm-f button.primary"); pg.wait_for_selector("#s-home"); pg.wait_for_timeout(600)

    # ---------- profile extras ----------
    pg.evaluate("TM.go('profile')"); pg.wait_for_selector(".feat-extra")
    ok("profile: analytics, heatmap, learning path, goals, comparison, season, certificate, replay panels",
       pg.locator(".feat-extra .panel").count() >= 8 and pg.locator(".hm-k").count() >= 40)
    ok("profile: learning path has 4 steps; drill is locked until weak keys exist", pg.locator("[data-step]").count() == 4 and pg.locator("[data-step='drill']").is_disabled())
    ok("profile: certificate is locked for a new player", pg.locator("#pf-cert").count() == 0)
    pg.select_option("#pf-cmp", "month"); ok("comparison switches range without errors", pg.locator("#pf-cmp-out table").count() == 1)

    # ---------- custom tests: create, share code, import ----------
    pg.evaluate("TM.go('tournaments')"); pg.wait_for_selector("text=Online server not connected")
    ok("online screens say so when the server is not configured (no fake data)", pg.locator("text=Online server not connected").count() == 1)
    pg.evaluate("TM.go('customs')"); pg.wait_for_selector("#ct-n")
    pg.fill("#ct-n", "My words"); pg.fill("#ct-t", "The quick brown fox jumps over the lazy dog near the river bank.")
    pg.click("#ct-add"); pg.wait_for_timeout(200)
    ok("custom test saved", pg.evaluate("TM.Store.player().customTests.length") == 1)
    code = pg.evaluate("TM.Feat.encodeTest(TM.Store.player().customTests[0])")
    back = pg.evaluate("(c => TM.Feat.decodeTest(c))(%r)" % code)
    ok("share code round-trips the test", back["name"] == "My words" and back["text"].startswith("The quick brown fox"), back)
    bad = pg.evaluate("(() => { try { TM.Feat.decodeTest('nope'); return 'no error'; } catch (e) { return 'error'; } })()")
    ok("import rejects a non-test code", bad == "error")

    # ---------- playlists ----------
    pg.evaluate("TM.go('playlists')"); pg.wait_for_selector("#pl-n")
    pg.fill("#pl-n", "Week 1"); pg.click("#pl-add"); pg.wait_for_timeout(200)
    pid = pg.evaluate("TM.Store.player().playlists[0].id"); pg.evaluate(f"TM.go('playlists', {{id:'{pid}'}})"); pg.wait_for_selector("#pl-add-it")
    pg.click("#pl-add-it"); pg.wait_for_timeout(200)
    ok("playlist item added", pg.evaluate("TM.Store.player().playlists[0].items.length") == 1)

    # ---------- challenge: symbol sprint typed exactly -> passes and pays coins once ----------
    coins0 = pg.evaluate("TM.Store.player().coins")
    pg.evaluate("TM.go('challenges')"); pg.wait_for_selector("[data-ch='symbol-sprint']")
    pg.click("[data-ch='symbol-sprint']"); pg.wait_for_selector("#r-text")
    pg.keyboard.type(text_of(pg), delay=5); pg.wait_for_selector("#s-results", timeout=30000)
    pl = pg.evaluate("TM.Store.player()")
    ok("challenge passed and rewarded 80 coins once", pl["challenges"]["symbol-sprint"]["done"] and pl["coins"] >= coins0 + 80, (pl["coins"], coins0))
    ok("results screen shows challenge result", pg.is_visible("text=Challenge passed!"))

    # ---------- ghost replay uses the timeline from that run ----------
    pg.evaluate("TM.go('replay')"); pg.wait_for_selector("#rp-play")
    pg.click("#rp-play"); pg.wait_for_timeout(400)
    ok("ghost replay animates two lanes", pg.locator("#rp-lanes .lane").count() == 2)

    # ---------- accessibility + Urdu ----------
    pg.evaluate("TM.go('settings')"); pg.wait_for_selector("#a-lg")
    pg.check("#a-hc"); pg.select_option("#a-lg", "ur"); pg.wait_for_timeout(150)
    ok("Urdu sets right-to-left and high contrast", pg.evaluate("document.documentElement.getAttribute('dir') === 'rtl' && document.documentElement.classList.contains('a11y-hc')"))
    pg.reload(); pg.wait_for_function("document.documentElement.getAttribute('dir') === 'rtl'", timeout=15000)
    ok("accessibility settings persist across reload", pg.evaluate("document.documentElement.classList.contains('a11y-hc')"))
    ok("no JavaScript errors", not errors, errors[:5])
    br.close()

    # ---------- offline: needs http://localhost for the service worker ----------
    port = free_port()
    srv = subprocess.Popen(["python3", "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(0.8)
        br, ctx = launch(p); pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html"); pg.wait_for_selector("#nm-i")
        pg.wait_for_timeout(1500)
        ok("service worker registered", pg.evaluate("navigator.serviceWorker.getRegistrations().then(r => r.length > 0)"))
        pg.reload(); pg.wait_for_timeout(1000)
        ctx.set_offline(True); pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        ok("app loads offline from cache", pg.locator("#nm-i").count() == 1 or pg.locator("#s-home").count() == 1, errs[:3])
        br.close()
    finally:
        srv.terminate()

print(f"\n{passed} passed, {failed} failed")
raise SystemExit(1 if failed else 0)
