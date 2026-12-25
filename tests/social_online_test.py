"""Browser test of the V2 online screens (tournaments, classroom, friends, spectate, season) against the REAL SQL
functions in supabase/v2_features.sql, through the same test bridge used by multiplayer_test.py.
Run: python3 tests/social_online_test.py   (needs Python Playwright, Google Chrome, PostgreSQL on /tmp/pg:5433)"""
import os, sys, json, subprocess, time, http.server, threading, functools
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
PSQL = ["psql", "-h", "/tmp/pg", "-p", "5433", "-U", "postgres", "-tAq"]; DB = "tm_social"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def sql(q): return subprocess.run(PSQL + ["-d", DB, "-c", q], capture_output=True, text=True).stdout.strip()

subprocess.run(PSQL + ["-c", f"drop database if exists {DB}", "-c", f"create database {DB}"], capture_output=True)
for f in [HERE + "/sb_stub.sql", ROOT + "/supabase/schema.sql", ROOT + "/supabase/v2_features.sql", ROOT + "/supabase/v5_seasons.sql", ROOT + "/supabase/v8_security_fixes.sql"]:
    r = subprocess.run(PSQL + ["-d", DB, "-v", "ON_ERROR_STOP=1", "-f", f], capture_output=True, text=True)
    if r.returncode: print("SQL setup failed", f, r.stderr[-400:]); sys.exit(1)
USERS = [("dddddddd-0000-0000-0000-000000000001", "Ali"), ("dddddddd-0000-0000-0000-000000000002", "Sara"), ("dddddddd-0000-0000-0000-000000000003", "Zed")]
for uid, n in USERS: sql(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{n.lower()}@test.com', '{{\"username\":\"{n}\"}}')")
sql(f"insert into public.tm_admins (user_id) values ('{USERS[0][0]}')")
CONFIG = "window.TM_CONFIG = { supabaseUrl: 'https://test-project.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
FAKE = open(HERE + "/fake-supabase.js").read()

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8892), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
subprocess.run(["pkill", "-f", "bridge.py"]); time.sleep(0.3)
brg = subprocess.Popen([sys.executable, HERE + "/bridge.py", DB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)

def player(br, i):
    uid, name = USERS[i]
    ctx = br.new_context(viewport={"width": 1280, "height": 860})
    seed = {"tables": {"tm_content": []}, "users": [{"id": uid, "email": name.lower() + "@test.com", "password": "secret123"}],
            "session": {"user": {"id": uid, "email": name.lower() + "@test.com"}}, "storage": [], "bridge": "http://127.0.0.1:8898", "bridgeAll": True}
    ctx.add_init_script("if(!localStorage.getItem('__fakesb'))localStorage.setItem('__fakesb'," + json.dumps(json.dumps(seed)) + ");")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
    pg.route("**/config.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
    pg.route("**/config.runtime.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
    pg.route("**/js/vendor/supabase.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE))
    pg.goto("http://127.0.0.1:8892/index.html"); pg.wait_for_selector("#nm-i"); pg.fill("#nm-i", name); pg.click("#nm-f button.primary"); pg.wait_for_selector("#s-home"); pg.wait_for_timeout(500)
    return ctx, pg

def wait_text(pg, sel, needle, timeout=12000):
    try:
        pg.wait_for_function("(a) => { const e = document.querySelector(a[0]); return e && e.textContent.indexOf(a[1]) >= 0; }", arg=[sel, needle], timeout=timeout); return True
    except Exception:
        return False

try:
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ca, ali = player(br, 0); cs, sara = player(br, 1); cz, zed = player(br, 2)
        live_text = "The quick brown fox jumps over the lazy dog and keeps running."

        # ---- Ali (admin + teacher): create a live tournament through the admin RPC
        ali.evaluate("""(async () => { const s = new Date(Date.now() - 3600e3).toISOString(), e = new Date(Date.now() + 3600e3).toISOString();
            await TM.Online.adminCreateTournament('Friday Cup', %s, s, e); })()""" % json.dumps(live_text))
        ok("admin creates a tournament through the server", sql("select count(*) from public.tm_tournaments") == "1")

        # ---- Sara: tournament list shows the text and plays it
        sara.evaluate("TM.go('tournaments')")
        ok("tournaments screen lists the live cup", wait_text(sara, "#tn-list", "Friday Cup"))
        sara.click("[data-play='0']"); sara.wait_for_selector("#r-text")
        sara.keyboard.type(live_text, delay=90)  # ~130 WPM: a plausible human pace (the server rejects impossible speed and too-short runs)
        sara.wait_for_selector("#s-results", timeout=30000)
        ok("tournament result is saved by the server", wait_text(sara, "#tn-status", "result saved", 15000), sara.inner_text("#tn-status") if sara.locator("#tn-status").count() else "no banner")
        ok("server stored Sara's tournament entry", sql("select count(*) from public.tm_tournament_entries") == "1")
        sara.evaluate("TM.go('tournaments')"); sara.wait_for_timeout(300)
        sara.click("[data-board='0']"); ok("tournament board lists the player", wait_text(sara, "#modal", "Sara", 8000))
        sara.keyboard.press("Escape"); sara.wait_for_timeout(100)

        # ---- Classroom: Ali creates a class and an assignment; Sara joins and submits
        ali.evaluate("TM.go('classes')"); ali.wait_for_selector("#cl-n")
        ali.fill("#cl-n", "Grade 5"); ali.click("#cl-make"); ali.wait_for_timeout(700)
        code = sql("select code from public.tm_classes limit 1")
        ok("teacher gets a six-letter class code", len(code) == 6, code)
        sara.evaluate("TM.go('classes')"); sara.wait_for_selector("#cl-c")
        sara.fill("#cl-c", code); sara.click("#cl-join"); sara.wait_for_timeout(700)
        ok("student joins with the code", sql("select count(*) from public.tm_class_members") == "1")
        cid = sql("select id from public.tm_classes limit 1")
        ali.evaluate(f"TM.go('classes', {{id: '{cid}'}})"); ali.wait_for_selector("#as-add")
        ali.fill("#as-t", "Week 1"); ali.fill("#as-x", "The quick brown fox jumps over the lazy dog every single morning.")
        ali.click("#as-add"); ali.wait_for_timeout(700)
        ok("teacher adds an assignment", sql("select count(*) from public.tm_assignments") == "1")
        sara.evaluate(f"TM.go('classes', {{id: '{cid}'}})"); sara.wait_for_selector("[data-type='0']")
        sara.click("[data-type='0']"); sara.wait_for_selector("#r-text")
        sara.keyboard.type("The quick brown fox jumps over the lazy dog every single morning.", delay=90)
        sara.wait_for_selector("#s-results", timeout=30000)
        ok("assignment result is saved by the server", wait_text(sara, "#as-status", "result saved", 15000))
        ok("server stored the assignment result", sql("select count(*) from public.tm_assignment_results") == "1")
        zed.evaluate(f"TM.go('classes', {{id: '{cid}'}})"); zed.wait_for_timeout(600)
        ok("a non-member cannot open the class", wait_text(zed, "#toasts", "not in this class", 8000))

        # ---- Friends: Sara asks Ali with his code; Ali accepts
        ali.evaluate("TM.go('friends')"); ali.wait_for_function("document.querySelector('#fr-code') && document.querySelector('#fr-code').textContent.length === 8")
        ali_code = ali.inner_text("#fr-code").strip()
        sara.evaluate("TM.go('friends')"); sara.wait_for_selector("#fr-add")
        sara.fill("#fr-in", ali_code); sara.click("#fr-add"); sara.wait_for_timeout(600)
        ok("friend request is pending", sql("select status from public.tm_friendships") == "pending")
        ali.evaluate("TM.go('friends')"); ali.wait_for_timeout(700)
        ok("the other player sees an Accept button", ali.locator("[data-acc='0']").count() == 1)
        ali.click("[data-acc='0']"); ali.wait_for_timeout(700)
        ok("accepting makes the friendship active", sql("select status from public.tm_friendships") == "accepted")

        # ---- Spectate: Zed watches a room Ali creates
        room = ali.evaluate("TM.Online.roomCreate('The quick brown fox jumps over the lazy dog for the room test.').then(r => r.code)")
        zed.evaluate("TM.go('spectate')"); zed.wait_for_selector("#sp-c")
        zed.fill("#sp-c", room); zed.click("#sp-go")
        ok("spectator sees the room live (read only)", wait_text(zed, "#sp-view", room, 8000))

        # ---- Season: Ali settles last week (no points last week, so the server says so; nothing is paid)
        ali.evaluate("TM.go('tournaments')"); ali.wait_for_selector("#tn-close")
        ali.click("#tn-close"); ok("season settle gives a clear answer (nothing to pay)", wait_text(ali, "#tn-close-msg", "No points", 8000))

        br.close()
finally:
    brg.terminate(); srv.shutdown()

print(f"\n{passed} passed, {failed} failed")
if errors: print("page errors:", errors[:5])
raise SystemExit(1 if failed or errors else 0)
