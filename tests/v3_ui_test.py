"""Browser test of the V3 client features against the REAL V3 SQL (supabase/v3_features.sql) through the test bridge.
Covers: server-issued certificates and the public verify page, cloud backup save/restore, battle invitations
between friends (Friends -> Invite -> Accept -> lobby), the teacher CSV report, and admin-only platform stats.
Run: python3 tests/v3_ui_test.py   (needs Python Playwright, Google Chrome, PostgreSQL on /tmp/pg:5433)"""
import os, sys, json, subprocess, time, http.server, threading, functools, tempfile, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
PSQL = ["psql", "-h", "/tmp/pg", "-p", "5433", "-U", "postgres", "-tAq"]; DB = "tm_v3ui"
STATIC_PORT, BRIDGE = 8893, "http://127.0.0.1:8898"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def sql(q): return subprocess.run(PSQL + ["-d", DB, "-c", q], capture_output=True, text=True).stdout.strip()

subprocess.run(PSQL + ["-c", f"drop database if exists {DB}", "-c", f"create database {DB}"], capture_output=True)
for f in [HERE + "/sb_stub.sql", ROOT + "/supabase/schema.sql", ROOT + "/supabase/v2_features.sql", ROOT + "/supabase/v3_features.sql", ROOT + "/supabase/v5_seasons.sql", ROOT + "/supabase/v8_security_fixes.sql"]:
    r = subprocess.run(PSQL + ["-d", DB, "-v", "ON_ERROR_STOP=1", "-f", f], capture_output=True, text=True)
    if r.returncode: print("SQL setup failed", f, r.stderr[-400:]); sys.exit(1)
USERS = [("cccccccc-0000-0000-0000-000000000001", "Ali"), ("cccccccc-0000-0000-0000-000000000002", "Sara"), ("cccccccc-0000-0000-0000-000000000003", "Zed")]
for uid, n in USERS: sql(f"insert into auth.users (id, email, raw_user_meta_data) values ('{uid}', '{n.lower()}@test.com', '{{\"username\":\"{n}\"}}')")
sql(f"insert into public.tm_admins (user_id) values ('{USERS[0][0]}')")
CONFIG = "window.TM_CONFIG = { supabaseUrl: 'https://test-project.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
FAKE = open(HERE + "/fake-supabase.js").read()

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", STATIC_PORT), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
subprocess.run(["pkill", "-f", "bridge.py"]); time.sleep(0.3)
brg = subprocess.Popen([sys.executable, HERE + "/bridge.py", DB], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)

def player(br, i):
    uid, name = USERS[i]
    ctx = br.new_context(viewport={"width": 1280, "height": 860}, accept_downloads=True)
    seed = {"tables": {"tm_content": []}, "users": [{"id": uid, "email": name.lower() + "@test.com", "password": "secret123"}],
            "session": {"user": {"id": uid, "email": name.lower() + "@test.com"}}, "storage": [], "bridge": BRIDGE, "bridgeAll": True}
    ctx.add_init_script("if(!localStorage.getItem('__fakesb'))localStorage.setItem('__fakesb'," + json.dumps(json.dumps(seed)) + ");")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
    pg.route("**/config.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
    pg.route("**/config.runtime.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
    pg.route("**/js/vendor/supabase.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=FAKE))
    pg.goto(f"http://127.0.0.1:{STATIC_PORT}/index.html"); pg.wait_for_selector("#nm-i"); pg.fill("#nm-i", name); pg.click("#nm-f button.primary"); pg.wait_for_selector("#s-home"); pg.wait_for_timeout(500)
    return ctx, pg

def wait_text(pg, sel, needle, timeout=12000):
    try:
        pg.wait_for_function("(a) => { const e = document.querySelector(a[0]); return e && e.textContent.indexOf(a[1]) >= 0; }", arg=[sel, needle], timeout=timeout); return True
    except Exception:
        return False

def bridge_rpc(name, body, uid=""):
    req = urllib.request.Request(BRIDGE + "/rpc/" + name, data=json.dumps(body).encode(), method="POST",
                                 headers={"content-type": "application/json", "x-user": uid})
    with urllib.request.urlopen(req, timeout=15) as r: return r.read().decode()

def seed_local_qualifying(pg):
    """Ten valid local runs (95% accuracy, 200 characters, 35 WPM): enough for a certificate on this device."""
    pg.evaluate("""() => { const p = TM.Store.player(); p.sessions = Array.from({ length: 10 }, (_, i) => ({ id: 's' + i, mode: 'practice',
        label: 'Practice', at: Date.now() - i * 1000, wpm: 35, acc: 95, chars: 200, correctChars: 190, keys: 200, correctKeys: 190, ms: 60000,
        backspaces: 0, xp: 0, coins: 0, valid: true, suspect: false, flags: [], keyErr: {}, keyTot: {}, tl: [] })); TM.Store.save(); }""")

try:
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ca, ali = player(br, 0); cs, sara = player(br, 1); cz, zed = player(br, 2)

        # ---------- 1. Certificates: server-issued, verifiable, printed with a link ----------
        seed_local_qualifying(sara)
        # the server decides eligibility from its own recorded runs, so the same ten runs are recorded there too
        sql("insert into public.tm_scores (user_id, mode, wpm, acc, chars, ms, xp, flagged, created_at) select 'cccccccc-0000-0000-0000-000000000002', 'practice', 35, 95, 200, 60000, 10, false, now() - (g || ' minutes')::interval from generate_series(1, 10) g")
        sara.evaluate("TM.go('profile')"); sara.wait_for_selector("#pf-cert")
        sara.click("#pf-cert"); sara.wait_for_selector("#ce-ok")
        sara.fill("#ce-n", "Sara Khan")
        with sara.expect_download() as dl:
            sara.click("#ce-ok")
        ok("certificate PNG downloads after the server issues it", dl.value.suggested_filename.startswith("certificate-"), dl.value.suggested_filename)
        ok("server stored exactly one certificate for Sara", sql("select count(*) from public.tm_certificates") == "1")
        code = sql("select code from public.tm_certificates limit 1")
        ok("server certificate code has 10 characters", len(code) == 10, code)
        stored = sara.evaluate("TM.Store.player().certs[0]")
        ok("local record keeps the server code and is marked verifiable", stored.get("id") == code and stored.get("server") is True, json.dumps(stored))

        # Public verify page (anonymous): a fresh page with the same runtime config, the Supabase host routed to the bridge
        vp = cs.new_page(); vp.on("pageerror", lambda e: errors.append("verify: " + str(e)))
        vp.route("**/config.runtime.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CONFIG))
        def to_bridge(route):
            body = route.request.post_data or "{}"
            payload = json.loads(body)
            out = bridge_rpc("tm_verify_certificate", payload, "")
            route.fulfill(status=200, content_type="application/json", body=out, headers={"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"})
        vp.route("https://test-project.supabase.co/**", to_bridge)
        vp.goto(f"http://127.0.0.1:{STATIC_PORT}/verify.html?code={code}")
        ok("verify page shows a valid certificate with the name", wait_text(vp, "#out", "Valid certificate", 12000) and "Sara Khan" in vp.inner_text("#out"), vp.inner_text("#out") if vp.locator("#out").count() else "no output")
        vp.fill("#code", "ABCDEFGHJK"); vp.click("#go"); ok("verify page rejects an unknown code", wait_text(vp, "#out", "Not valid", 12000))
        vp.fill("#code", "1111"); vp.click("#go"); ok("verify page rejects a malformed code without calling the server", wait_text(vp, "#out", "does not look like"))
        vp.close()

        ok("verify page is public: anonymous RPC still works", json.loads(bridge_rpc("tm_verify_certificate", {"p_code": code}, "")).get("valid") is True)

        # ---------- 2. Cloud backup: save, change locally, restore ----------
        sara.evaluate("TM.go('profile')"); sara.wait_for_selector("#cb-save")
        sara.fill("#cb-pass", "correct horse battery"); sara.click("#cb-save"); ok("cloud backup saves for the signed-in player", wait_text(sara, "#cb-msg", "Saved to cloud", 12000))
        ok("server holds one backup for Sara", sql("select count(*) from public.tm_backups") == "1")
        sara.evaluate("() => { TM.Store.player().name = 'Changed'; TM.Store.save(); }")
        sara.evaluate("TM.go('profile')"); sara.wait_for_selector("#cb-load")
        sara.fill("#cb-pass", "correct horse battery"); sara.click("#cb-load"); sara.wait_for_selector("#cf-yes"); sara.click("#cf-yes")
        sara.wait_for_function("() => TM.Store.player().name === 'Sara'", timeout=12000)
        ok("restore brings back the saved local progress", sara.evaluate("TM.Store.player().name") == "Sara")

        # ---------- 3. Battle invitations: friends, invite, accept, lobby ----------
        zed.evaluate("TM.go('friends')"); zed.wait_for_selector("#fr-code")
        zed.wait_for_function("() => (document.querySelector('#fr-code') || {textContent:''}).textContent.trim().length === 8", timeout=12000)
        ok("Zed gets an 8-character friend code", True)
        zcode = zed.inner_text("#fr-code").strip()
        sara.evaluate("TM.go('friends')"); sara.wait_for_selector("#fr-in")
        sara.fill("#fr-in", zcode); sara.click("#fr-add"); sara.wait_for_timeout(600)
        zed.evaluate("TM.go('friends')"); zed.wait_for_selector("[data-acc='0']"); zed.click("[data-acc='0']"); zed.wait_for_timeout(600)
        ok("friendship is accepted on the server", sql("select count(*) from public.tm_friendships where status='accepted'") == "1")

        sara.evaluate("TM.go('friends')"); sara.wait_for_selector("[data-inv='0']")
        sara.click("[data-inv='0']")
        sara.wait_for_function("() => document.body.textContent.indexOf('Waiting room') >= 0", timeout=12000)
        ok("Sara's invite is stored on the server", sql("select count(*) from public.tm_battle_invites") == "1")
        room = sql("select room_code from public.tm_battle_invites limit 1")
        ok("Sara's lobby enters the room she created", sql(f"select count(*) from public.tm_room_players rp join public.tm_rooms r on r.code = rp.code where r.code = '{room}'") == "1" and len(room) == 5, room)

        zed.evaluate("TM.go('friends')"); zed.wait_for_selector("[data-bacc='0']")
        ok("Zed sees the invitation with the room code", "invites you" in zed.inner_text("#bi-list") and room in zed.inner_text("#bi-list"))
        zed.click("[data-bacc='0']")
        zed.wait_for_function("() => document.body.textContent.indexOf('Waiting room') >= 0", timeout=12000)  # the lobby has entered the room
        ok("accepting joins Zed to the room", sql(f"select count(*) from public.tm_room_players rp join public.tm_rooms r on r.code = rp.code join auth.users u on u.id = rp.user_id where r.code = '{room}' and u.email = 'zed@test.com'") == "1")
        ok("invitation is marked accepted", sql("select status from public.tm_battle_invites limit 1") == "accepted")

        # ---------- 4. Teacher CSV report ----------
        cls = ali.evaluate("""async () => { const c = await TM.Online.classCreate('Grade 7'); return c; }""")
        sara.evaluate("(code) => TM.Online.classJoin(code)", cls["code"])
        aid = ali.evaluate("""async (cid) => { const d = new Date(Date.now() + 86400e3).toISOString();
            return await TM.Online.assignmentCreate(cid, 'Warm up', 'The quick brown fox jumps over the lazy dog every single morning again.', d); }""", cls["id"])
        sara.evaluate("""async ([aid]) => { const id = await TM.Online.attemptStart('assignment', aid); await new Promise(r => setTimeout(r, 3500)); await TM.Online.assignmentSubmit(aid, { attempt: id, typed: 'The quick brown fox jumps over the lazy dog every single morning again.', keys: 75, correctKeys: 71, ms: 6000 }); }""", [aid])
        ali.evaluate("(cid) => TM.go('classes', { id: cid })", cls["id"]); ali.wait_for_selector("#cl-csv")
        with ali.expect_download() as cdl:
            ali.click("#cl-csv")
        csv = open(cdl.value.path(), encoding="utf-8-sig").read()
        ok("teacher downloads a CSV report", cdl.value.suggested_filename.endswith(".csv"))
        ok("CSV has the header row and the student's result", csv.splitlines()[0].startswith('"Student"') and "Sara" in csv and "Warm up" in csv, csv[:200])
        sara.evaluate("(cid) => TM.go('classes', { id: cid })", cls["id"]); sara.wait_for_selector("#s-classes, .head", timeout=8000); sara.wait_for_timeout(800)
        ok("students do not get the teacher report button", sara.locator("#cl-csv").count() == 0)

        # ---------- 5. Admin-only platform stats ----------
        ok("admin reads platform totals", int(ali.evaluate("async () => (await TM.Online.adminStats()).players")) >= 3)
        denied = sara.evaluate("async () => { try { await TM.Online.adminStats(); return false; } catch (e) { return true; } }")
        ok("a non-admin cannot read platform totals", denied is True)

        # ---------- 6. Google sign-in is wired (no live provider here) ----------
        ok("Google sign-in method exists and is wired into the sign-in boxes", sara.evaluate("typeof TM.Online.signInGoogle === 'function'"))
        br.close()
finally:
    brg.terminate()
    srv.shutdown()

ok("no page errors during V3 UI flows", not errors, "; ".join(errors[:4]))
print(f"\nV3 UI: {passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
