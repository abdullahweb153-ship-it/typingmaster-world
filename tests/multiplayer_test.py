"""Multiplayer + online test with TWO real browsers against a real PostgreSQL database running supabase/schema.sql.
The browser talks to Postgres through tests/bridge.py (each request runs as the signed-in user, so row-level security
and the checked functions are really exercised). tests/fake-supabase.js stands in only for the network layer of supabase-js.
Needs PostgreSQL 16 on /tmp/pg port 5433 (see tests/run_all.sh)."""
import os, sys, json, subprocess, time, http.server, threading, functools
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
PSQL = ["psql", "-h", "/tmp/pg", "-p", "5433", "-U", "postgres", "-tAq"]; DB = "tm_mp"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def sql(q): return subprocess.run(PSQL + ["-d", DB, "-c", q], capture_output=True, text=True).stdout.strip()
subprocess.run(PSQL + ["-c", f"drop database if exists {DB}", "-c", f"create database {DB}"], capture_output=True)
for f in [HERE + "/sb_stub.sql", ROOT + "/supabase/schema.sql", ROOT + "/supabase/v2_features.sql", ROOT + "/supabase/v5_seasons.sql", ROOT + "/supabase/v8_security_fixes.sql"]:
    r = subprocess.run(PSQL + ["-d", DB, "-v", "ON_ERROR_STOP=1", "-f", f], capture_output=True, text=True)
    if r.returncode: print("SQL setup failed", r.stderr[-300:]); sys.exit(1)
USERS = [("bbbbbbbb-0000-0000-0000-000000000001", "Ali"), ("bbbbbbbb-0000-0000-0000-000000000002", "Sara")]
for uid, n in USERS: sql(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{n.lower()}@test.com', '{{\"username\":\"{n}\"}}')")

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8891), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
subprocess.run(["pkill", "-f", "bridge.py"]); time.sleep(0.3)
brg = subprocess.Popen([sys.executable, HERE + "/bridge.py", DB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
FAKE = open(HERE + "/fake-supabase.js").read()
CONFIG = "window.TM_CONFIG = { supabaseUrl: 'https://test-project.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"

def player(br, i):
    uid, name = USERS[i]
    ctx = br.new_context(viewport={"width": 1280, "height": 860})
    seed = {"tables": {"tm_content": []}, "users": [{"id": uid, "email": name.lower() + "@test.com", "password": "secret123"}], "session": {"user": {"id": uid, "email": name.lower() + "@test.com"}},
            "storage": [], "bridge": "http://127.0.0.1:8898", "bridgeAll": True}
    ctx.add_init_script("if(!localStorage.getItem('__fakesb'))localStorage.setItem('__fakesb'," + json.dumps(json.dumps(seed)) + ");")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
    pg.route("**/config.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
    pg.route("**/config.runtime.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))  # generated file overrides config.js at load
    pg.route("**/js/vendor/supabase.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE))
    pg.goto("http://127.0.0.1:8891/index.html"); pg.wait_for_selector("#nm-i"); pg.fill("#nm-i", name); pg.click("#nm-f button.primary"); pg.wait_for_selector("#s-home"); pg.wait_for_timeout(500)
    return ctx, pg
def text_of(pg): return pg.evaluate("[...document.querySelectorAll('#mp-text span')].map(s=>s.textContent).join('')")

try:
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ca, a = player(br, 0); cb, b = player(br, 1)
        ok("online mode is configured and signed in", a.evaluate("TM.Online.configured() && !!TM.Online.user()"))
        a.evaluate("TM.go('multi')"); a.wait_for_selector("#mp-create", timeout=8000); ok("lobby: create room / join with code", a.is_visible("#mp-code"))
        a.click("#mp-create"); a.wait_for_selector("#mp-copy", timeout=8000)
        code = sql("select code from public.tm_rooms"); ok("room created in the database with a 5-letter code", len(code) == 5 and code in a.inner_text("#s-multi"), code)
        ok("host cannot start alone", a.locator("#mp-start").is_disabled())
        b.evaluate("TM.go('multi')"); b.wait_for_selector("#mp-code"); b.fill("#mp-code", "QQQQQ"); b.click("#mp-join button"); b.wait_for_timeout(700)
        ok("wrong room code is refused", "Room not found" in b.inner_text("#toasts"))
        b.fill("#mp-code", code.lower()); b.click("#mp-join button"); b.wait_for_selector("text=Waiting for the host", timeout=8000)
        a.wait_for_function("document.querySelectorAll('#s-multi .row b').length >= 2 && !document.getElementById('mp-start').disabled", timeout=8000)
        ok("host sees Sara join (real second player)", "Sara" in a.inner_text("#s-multi") and "Ali" in b.inner_text("#s-multi"))
        a.click("#mp-start"); a.wait_for_selector("#mp-board", timeout=8000); b.wait_for_selector("#mp-board", timeout=8000)
        ok("both players get the race screen with the same text", text_of(a) == text_of(b) and len(text_of(a)) > 20)
        a.keyboard.type("abc"); ok("typing is blocked during the server countdown", a.locator("#mp-text span.ok, #mp-text span.no").count() == 0)
        a.wait_for_function("document.getElementById('mp-st').textContent === 'GO!'", timeout=9000); b.wait_for_function("document.getElementById('mp-st').textContent === 'GO!'", timeout=9000)
        t = text_of(a); half = len(t) // 2
        a.keyboard.type(t[:half], delay=110); a.wait_for_timeout(1500)
        ok("Sara sees Ali's live progress", "%" in b.inner_text("#mp-board") and int(sql("select typed from public.tm_room_players where username = 'Ali'") or 0) >= half - 2, b.inner_text("#mp-board")[:120])
        a.keyboard.type(t[half:], delay=110); a.wait_for_function("document.getElementById('mp-st').textContent.indexOf('Finished') === 0", timeout=20000)
        ok("Ali finishes in 1st place (decided by the server)", "place 1" in a.inner_text("#mp-st") and sql("select place from public.tm_room_players where username='Ali'") == "1")
        b.keyboard.type(t[:-1], delay=110); b.keyboard.type("#" if t[-1] != "#" else "x", delay=120); b.keyboard.press("Backspace"); b.keyboard.type(t[-1], delay=120)
        try: b.wait_for_function("document.getElementById('mp-st').textContent.indexOf('Finished') === 0", timeout=20000)
        except Exception: print("DEBUG st=", b.inner_text("#mp-st"), "| toasts=", b.inner_text("#toasts"), "| typed=", b.locator("#mp-text span.ok, #mp-text span.no").count(), len(t), sql("select username, typed, correct, errors, place from public.tm_room_players"), sql("select status from public.tm_rooms")); raise
        ok("Sara finishes 2nd", "place 2" in b.inner_text("#mp-st") and sql("select status from public.tm_rooms") == "finished")
        a.wait_for_timeout(1500); ok("final board shows both places", "place 1" in a.inner_text("#mp-board") and "place 2" in a.inner_text("#mp-board"))
        pa = a.evaluate("TM.Store.player()"); ok("local rewards + multiplayer race counted", pa["records"]["mpRaces"] == 1 and pa["records"]["raceWins"] == 1 and pa["history"][0]["mode"] == "multi")
        a.wait_for_timeout(800); ok("result also submitted to the server (checked score)", int(sql("select count(*) from public.tm_scores where mode = 'multi'")) >= 1)
        a.evaluate("TM.go('leaderboard')"); a.click("[data-seg=tab] [data-v=online]"); a.wait_for_timeout(1200); ok("online leaderboard shows server scores", "Ali" in a.inner_text("#lb"))
        # cheating attempt from the browser console is rejected by the server
        r = a.evaluate("TM.Online.resetRun(), TM.Online.beginRun(), TM.Online.submitResult({mode:'practice', chars:5000, correctChars:5000, keys:5000, correctKeys:5000, ms:5000}).then(()=> 'ACCEPTED', e => e.message)")
        ok("console cheat (3000 WPM) rejected by the server", "server clock" in r or "slow down" in r, r)
        br.close()
finally:
    brg.terminate(); srv.shutdown()
ok("no JavaScript errors", not errors, errors[:5])
print(f"{passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
