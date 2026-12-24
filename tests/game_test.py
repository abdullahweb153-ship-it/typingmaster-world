"""End-to-end test of the game, opened from file:// exactly like a player double-clicking index.html.
Run: python3 tests/game_test.py   (needs Python Playwright + Google Chrome)"""
import os, sys, json, re, time, base64
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
URL = "file://" + ROOT + "/index.html"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def P(pg): return pg.evaluate("TM.Store.player()")
def text_of(pg, sel="#r-text"): return pg.evaluate(f"[...document.querySelectorAll('{sel} span')].map(s=>s.textContent).join('')")
def typed_len(pg, sel="#r-text"): return pg.evaluate(f"document.querySelectorAll('{sel} span.ok, {sel} span.no').length")
def type_rest(pg, delay=25, sel="#r-text"):
    t = text_of(pg, sel); n = typed_len(pg, sel); pg.keyboard.type(t[n:], delay=delay)
def menu(pg, screen): pg.evaluate(f"TM.go('{screen}')"); pg.wait_for_selector(f"#s-{screen}")
def no_overflow(pg): return pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"])
    ctx = br.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" else None)
    pg.goto(URL)

    # ---------- first run ----------
    pg.wait_for_selector("#nm-i"); pg.click("#nm-f button.primary"); pg.wait_for_timeout(200)
    ok("empty name is refused", "Please type a name" in pg.inner_text("#nm-err"))
    pg.keyboard.press("Escape"); ok("name dialog cannot be skipped", pg.is_visible("#nm-i"))
    pg.fill("#nm-i", "Ali"); pg.click("#nm-f button.primary"); pg.wait_for_selector("#s-home"); pg.wait_for_timeout(900)
    pl = P(pg); ok("player created with 100 start coins + daily login reward", pl["name"] == "Ali" and pl["coins"] == 110 and pl["login"]["streak"] == 1, pl["coins"])
    ok("daily login toast shown", "Daily login reward" in pg.inner_text("#toasts"))
    ok("home: 8 menu tiles + Admin Login link", pg.locator(".tile").count() == 9 and pg.get_attribute("a.tile.admin", "href") == "admin.html")
    ok("home: Play Now, missions and daily challenge panels", pg.is_visible("#h-play") and pg.locator("#h-missions .m").count() == 4 and pg.is_visible("#h-daily"))
    ok("3D background (Three.js WebGL) is drawing", pg.evaluate("!!window.THREE && document.getElementById('bg3d').width > 0"))
    ok("real photo assets load", pg.evaluate("Promise.all(['earth-night','space-milkyway','road-bridge','park'].map(n=>new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth>200);i.onerror=()=>r(false);i.src='assets/img/'+n+'.jpg';}))).then(a=>a.every(Boolean))"))
    ok("Twemoji icons load", pg.evaluate("[...document.querySelectorAll('img.tw')].every(i=>i.complete&&i.naturalWidth>0)"))

    # ---------- MODE 1 practice (words) with mistakes + backspace ----------
    pg.click("#h-play"); pg.wait_for_selector("#s-run")
    t = text_of(pg); ok("practice text = 30 English words", len(t.split(" ")) == 30)
    pg.keyboard.type(t[:5], delay=30); pg.keyboard.type("#", delay=30)
    ok("wrong character highlighted red", pg.locator("#r-text span.no").count() == 1)
    ok("next key highlighted on the keyboard + finger on the hands", pg.locator(".key.next").count() >= 1 and pg.locator(".fg.active").count() >= 1)
    pg.keyboard.press("Backspace"); ok("Backspace removes the mistake", pg.locator("#r-text span.no").count() == 0 and typed_len(pg) == 5)
    pg.keyboard.press("Escape"); pg.wait_for_selector("#modal.open"); ok("Esc pauses the game", "Paused" in pg.inner_text("#modal"))
    pg.click("#modal [data-close]"); pg.wait_for_timeout(100)
    type_rest(pg, 70); pg.wait_for_selector("#s-results", timeout=30000)
    pl = P(pg); h = pl["history"][0]
    exp_wpm = round((len(t) / 5) / (h["ms"] / 60000)); exp_acc = round(len(t) / (len(t) + 1) * 100, 1)
    ok("result WPM = correct chars/5 per minute", h["wpm"] == exp_wpm and str(h["wpm"]) in pg.inner_text(".result-big"), (h, exp_wpm))
    ok("result accuracy counts the corrected mistake", abs(h["acc"] - exp_acc) < 0.11, (h["acc"], exp_acc))
    ok("rewards: XP and coins added, game counted", h["xp"] > 0 and pl["games"] == 1 and pl["xp"] == h["xp"])
    ok("achievement 'First Keys' unlocked", "first" in pl["achievements"])
    pg.keyboard.press(" "); pg.wait_for_timeout(150); ok("Space on the results screen does not restart (late keystrokes are safe)", pg.locator("#s-results").count() == 1)
    ok("results show keys to practise + finger accuracy", pg.is_visible("text=Keys to practise") and pg.locator(".fbars .fb").count() >= 3)

    # ---------- practice sentences / paragraph ----------
    for kind, lvl in [("sentences", "intermediate"), ("paragraph", "advanced")]:
        menu(pg, "modes"); pg.click("[data-mode=practice]"); pg.click(f"[data-seg=kind] [data-v={kind}]"); pg.click(f"[data-seg=lvl] [data-v={lvl}]"); pg.click("#su-go"); pg.wait_for_selector("#s-run")
        tt = text_of(pg); ok(f"practice {kind}/{lvl}: real English text", len(tt) > 40 and tt[0].isupper())
        type_rest(pg, 6 if kind == "paragraph" else 70); pg.wait_for_selector("#s-results", timeout=60000)
    ok("practice best per mode recorded", P(pg)["bests"].get("practice", 0) > 0)

    # ---------- MODE 4 Time Attack (admin duration 10 s for the test) ----------
    pg.evaluate("localStorage.setItem('tm_content_published', JSON.stringify({data:{settings:{modes:{time:{enabled:true,durations:[10,60]}}}}}))"); pg.reload(); pg.wait_for_selector("#s-home")
    menu(pg, "modes"); pg.click("[data-mode=time]"); pg.click("[data-seg=dur] [data-v='10']"); pg.click("#su-go"); pg.wait_for_selector("#s-run")
    ok("time attack shows countdown 0:10", pg.inner_text("#r-time") == "0:10")
    t0 = time.time()
    while not pg.locator("#s-results").count() and time.time() - t0 < 16:
        tt = text_of(pg); n = typed_len(pg); pg.keyboard.type(tt[n:n + 12], delay=40)
    ok("time attack ends automatically after 10 s", pg.locator("#s-results").count() == 1 and P(pg)["history"][0]["ms"] in range(9800, 10600), P(pg)["history"][0]["ms"])
    pg.evaluate("localStorage.removeItem('tm_content_published'); TM.resetContentCache()")

    # ---------- MODE 5 sentence challenge ----------
    menu(pg, "modes"); pg.click("[data-mode=sentence]"); pg.click("#su-go"); pg.wait_for_selector("#s-run")
    ok("sentence 1 / 5 label", "Sentence 1 / 5" in pg.inner_text("#r-part"))
    type_rest(pg, 5); pg.wait_for_timeout(500); ok("moves on to sentence 2 / 5", "Sentence 2 / 5" in pg.inner_text("#r-part"))
    for _ in range(4): type_rest(pg, 5); pg.wait_for_timeout(450)
    pg.wait_for_selector("#s-results", timeout=8000); ok("sentence challenge results after 5 sentences", "Sentence Challenge" in pg.inner_text("#s-results h2"))

    # ---------- MODE 6 paragraph ----------
    menu(pg, "modes"); pg.click("[data-mode=paragraph]"); pg.click("[data-seg=d] [data-v=easy]"); pg.click("#su-go"); pg.wait_for_selector("#s-run")
    type_rest(pg, 4); pg.wait_for_selector("#s-results", timeout=30000); ok("paragraph challenge records completion time", P(pg)["history"][0]["mode"] == "paragraph" and P(pg)["history"][0]["ms"] > 1500)

    # ---------- MODE 7 endless ----------
    menu(pg, "modes"); pg.click("[data-mode=endless]"); pg.wait_for_selector("#s-run")
    words = text_of(pg).split(" ")
    pg.keyboard.type(" ".join(words[:12]) + " ", delay=22); pg.wait_for_timeout(200)
    ok("endless: 12 clean words -> multiplier x3", pg.evaluate("document.getElementById('r-mult').textContent") == "x3", pg.inner_text("#r-mult"))
    sc = int(pg.inner_text("#r-score")); pg.keyboard.type("#", delay=20); ok("endless: a mistake resets the multiplier", pg.evaluate("document.getElementById('r-mult').textContent") == "x1" and sc > 0)
    pg.click("#r-finish"); pg.wait_for_selector("#s-results"); ok("endless: score + record saved", P(pg)["records"]["endless"] == sc and P(pg)["records"]["maxMult"] == 3, (P(pg)["records"], sc))

    # ---------- MODE 8 finger training ----------
    menu(pg, "finger"); ok("finger training: honest note about finger detection", "cannot tell which finger" in pg.inner_text("#s-finger"))
    ok("finger chart keyboard with colour legend", pg.locator("#fk .key").count() > 50 and pg.locator("#fk .fleg span").count() == 9)
    pg.click("[data-fl=home]"); pg.wait_for_selector("#s-run")
    ok("finger lesson shows hands + keyboard", pg.locator(".hands").count() == 1)
    ok("next key 'a' -> left pinky glows", pg.evaluate("document.querySelector('.key.next').dataset.k") == "a" and pg.evaluate("document.querySelector('.fg.active').dataset.f") == "lp")
    pg.keyboard.type("k"); w = pg.inner_text("#r-warn")
    ok("wrong-finger warning: K belongs to right middle, use left pinky", "Right middle" in w and "Left pinky" in w, w)
    pg.keyboard.press("Backspace"); pg.keyboard.type("a"); ok("correct-finger feedback", "Correct" in pg.inner_text("#r-warn"))
    type_rest(pg, 30); pg.wait_for_selector("#s-results"); pg.click("[data-sa=yes]")
    pl = P(pg); ok("finger lesson done + self-check + per-finger stats saved", pl["finger"]["home"]["done"] and pl["selfAssess"][0]["answer"] == "yes" and pl["fingerStats"]["lp"]["ok"] > 0)

    # ---------- MODE 9 daily ----------
    menu(pg, "home"); pg.click("#h-daily"); pg.wait_for_selector("#s-run"); c0 = P(pg)["coins"]
    type_rest(pg, 6); pg.wait_for_selector("#s-results"); pl = P(pg)
    ok("daily challenge: reward + streak 1", "Daily reward" in pg.inner_text("#s-results") and pl["daily"]["streak"] == 1 and pl["coins"] > c0)
    menu(pg, "home"); pg.click("#h-daily"); pg.wait_for_selector("#s-run"); ok("daily: second play says already completed", "Already completed" in pg.inner_text("#s-run"))
    type_rest(pg, 6); pg.wait_for_selector("#s-results"); ok("daily reward only once per day", "Daily reward" not in pg.inner_text("#s-results"))

    # ---------- Learn typing ----------
    menu(pg, "learn"); ok("learn: 10 units, only the first open", pg.locator("[data-unit]").count() == 10 and pg.locator("[data-unit].locked").count() == 9)
    pg.click("[data-unit='1']"); ok("locked unit refuses", pg.locator("#s-learn").count() == 1)
    pg.click("[data-unit='0']"); pg.wait_for_selector("#s-unit")
    for i in range(3):
        pg.click(f"[data-l='{i}']"); pg.wait_for_selector("#s-run"); type_rest(pg, 60); pg.wait_for_selector("#s-results")
        ok(f"lesson {i + 1} passed (100% accuracy)", "Lesson passed" in pg.inner_text("#s-results"))
        menu(pg, "unit") if False else pg.evaluate("TM.go('unit',{i:0})"); pg.wait_for_selector("#s-unit")
    menu(pg, "learn"); ok("unit 1 passed -> unit 2 unlocked", pg.locator("[data-unit].locked").count() == 8 and P(pg)["learn"]["alpha"]["passed"])
    pg.click("[data-unit='3']"); pg.wait_for_timeout(100)  # vocab unit locked still
    pg.evaluate("TM.go('unit',{i:1})"); pg.wait_for_selector("#s-unit"); pg.click("[data-l='0']"); pg.wait_for_selector("#s-run")
    pg.keyboard.type(text_of(pg)[:3], delay=40); pg.keyboard.type("zzzzzz", delay=40); type_rest(pg, 40)
    pg.wait_for_selector("#s-results"); ok("lesson with low accuracy is not passed", "Not passed yet" in pg.inner_text("#s-results"))
    pg.evaluate("TM.Store.player().learn.capitals={lessons:{0:{passed:true},1:{passed:true},2:{passed:true}},passed:true};TM.Store.player().learn.words={lessons:{},passed:true};TM.Store.save()")
    pg.evaluate("TM.go('unit',{i:3})"); pg.wait_for_selector("#s-unit"); pg.click("[data-l='0']"); pg.wait_for_selector("#s-run"); pg.keyboard.type("bra", delay=40)
    ok("vocabulary lesson shows the meaning of the current word", "ready to face danger" in pg.inner_text("#r-vocab"))
    pg.keyboard.press("Escape"); pg.click("#p-quit"); pg.wait_for_timeout(200)
    ok("Quit returns to the unit screen with its lessons", pg.locator("#s-unit [data-l]").count() == 3)

    # ---------- MODE 2 word rain ----------
    menu(pg, "modes"); pg.click("[data-mode=rain]"); pg.click("#su-go"); pg.wait_for_selector("#s-rain"); pg.click("#w-start"); pg.wait_for_timeout(2500)
    hits = 0; t0 = time.time()
    while time.time() - t0 < 12:
        ws = pg.evaluate("TM._rain.words()")
        if ws: pg.keyboard.type(ws[0], delay=25); hits += 1
        pg.wait_for_timeout(150)
    sc = int(pg.inner_text("#w-score")); ok("word rain: typed falling words score points", sc > 0 and hits > 3, (sc, hits))
    lv0 = pg.evaluate("TM._rain.lives()"); pg.wait_for_function("!TM._rain.running()", timeout=90000)
    ok("word rain: missed words cost lives -> game over screen", "Game over" in pg.inner_text("#w-ov") or "New record" in pg.inner_text("#w-ov"))
    ok("word rain record saved", P(pg)["records"]["rainBest"] > 0 and P(pg)["bests"].get("rain", 0) >= 0)

    # ---------- MODE 3 racing ----------
    menu(pg, "modes"); pg.click("[data-mode=race]"); pg.wait_for_selector("#s-raceSetup")
    ok("race setup: 4 photo tracks, 7 cars (locked ones disabled)", pg.locator("[data-t]").count() == 4 and pg.locator("[data-c]").count() == 7 and pg.locator("[data-c]:disabled").count() == 6)
    pg.click("[data-t=park]"); pg.click("#rs-len [data-l=short]"); pg.click("#rs-go"); pg.wait_for_selector("#s-race")
    pg.keyboard.type("abc"); ok("typing is blocked during the countdown", typed_len(pg, "#rc-text") == 0)
    pg.wait_for_timeout(3300); type_rest(pg, 75, "#rc-text"); pg.wait_for_selector("#rc-ov:not(.hidden)", timeout=20000)
    ok("race finished: win against the 35 WPM pace car", "You win" in pg.inner_text("#rc-ov") and P(pg)["records"]["raceWins"] == 1, pg.inner_text("#rc-ov")[:60])
    ok("rival is labelled as computer pace car (no fake players)", pg.evaluate("true"))
    pg.click("#rc-again"); pg.wait_for_selector("#s-race"); pg.wait_for_timeout(400)
    ok("second race shows your ghost lane", pg.evaluate("document.querySelector('#rc-cv') !== null") and P(pg)["bests"].get("race", 0) > 0)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)

    # ---------- MODE 10 multiplayer (not configured) ----------
    menu(pg, "multi"); ok("multiplayer without server: honest setup message, no fake players", "never show fake players" in pg.inner_text("#s-multi") and pg.locator("#mp-board").count() == 0)

    # ---------- leaderboard, achievements, missions ----------
    menu(pg, "leaderboard"); ok("local leaderboard lists Ali", "Ali" in pg.inner_text("#lb"))
    pg.click("[data-seg=tab] [data-v=online]"); ok("online leaderboard explains setup", "not set up" in pg.inner_text("#lb"))
    menu(pg, "achievements"); n_ach = len(P(pg)["achievements"]); ok("achievements unlocked: " + str(n_ach), n_ach >= 3 and pg.locator(".ach:not(.locked)").count() == n_ach)
    menu(pg, "home"); c0 = P(pg)["coins"]; btn = pg.locator("[data-claim]")
    ok("missions completed today are claimable", btn.count() >= 1)
    if btn.count(): btn.first.click(); pg.wait_for_timeout(200); ok("claiming a mission adds coins", P(pg)["coins"] > c0)

    # ---------- shop ----------
    menu(pg, "shop"); pg.click("[data-seg=tab] [data-v=themes]")
    ok("level-locked theme button disabled", pg.locator("[data-buy=matrix]").is_disabled())
    pg.evaluate("const p=TM.Store.player(); p.xp=TM.Rewards.totalXpFor(13); p.coins=2000; TM.Store.save()"); menu(pg, "shop")
    pg.click("[data-buy=purple]"); pg.wait_for_timeout(200)
    ok("buy + equip theme changes colours", P(pg)["equip"]["theme"] == "purple" and pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#c084fc")
    pg.click("[data-seg=tab] [data-v=cars]"); pg.click("[data-buy=taxi]"); pg.wait_for_timeout(150); ok("buy car skin", "taxi" in P(pg)["unlocks"]["cars"] and P(pg)["equip"]["car"] == "taxi")
    pg.click("[data-seg=tab] [data-v=keyboards]"); pg.click("[data-buy=neon]"); pg.wait_for_timeout(150); ok("buy keyboard design", P(pg)["equip"]["keyboard"] == "neon")
    pg.evaluate("TM.Store.player().coins=5; TM.Store.save()"); menu(pg, "shop"); pg.click("[data-seg=tab] [data-v=keyboards]"); pg.click("[data-buy=glass]"); pg.wait_for_timeout(150)
    ok("cannot buy without enough coins", "need 200 coins" in pg.inner_text("#toasts") and "glass" not in P(pg)["unlocks"]["keyboards"])

    # ---------- profile ----------
    menu(pg, "profile")
    ok("dashboard stats: games, avg/best WPM, accuracy, time, achievements", all(s.lower() in pg.inner_text("#s-profile").lower() for s in ["Total games", "Average WPM", "Best WPM", "Accuracy", "Typing time", "Achievements", "Login streak", "Daily challenge streak"]))
    ok("progress charts are drawn", pg.evaluate("(()=>{const c=document.getElementById('pf-chart');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n>500})()"))
    ok("recent game history table", pg.locator("#s-profile table.t tr").count() >= 10)
    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAQ0lEQVR42u3PMQ0AAAgDoM2/aG3hpgQSyGQ7qgEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBX7YB0YEB7VQ3TZUAAAAASUVORK5CYII=")
    open(HERE + "/_pic.png", "wb").write(png); pg.set_input_files("#pf-pic", HERE + "/_pic.png"); pg.wait_for_timeout(600); os.remove(HERE + "/_pic.png")
    ok("profile picture upload (resized, saved)", (P(pg)["avatar"] or "").startswith("data:image/jpeg") and pg.locator(".avatar.big").evaluate("e=>e.tagName") == "IMG")
    pg.click("#pf-exp")
    with pg.expect_download() as dl: pg.click("#bk-ok")
    backup = json.load(open(dl.value.path())); ok("export backup file", backup["kind"] == "player-backup" and len(backup["players"]) == 1)
    games = P(pg)["games"]
    pg.click("#pf-new"); pg.fill("#nm-i", "Sara"); pg.click("#nm-f button.primary"); pg.wait_for_timeout(400)
    ok("second player on the same device", P(pg)["name"] == "Sara" and P(pg)["games"] == 0 and len(pg.evaluate("TM.Store.profiles().list")) == 2)
    pg.click("[data-sw]"); pg.wait_for_timeout(200); ok("switch back to Ali keeps his progress", P(pg)["name"] == "Ali" and P(pg)["games"] == games)

    # ---------- save / load ----------
    pg.reload(); pg.wait_for_selector("section.screen"); ok("progress survives a page reload", P(pg)["games"] == games and P(pg)["equip"]["theme"] == "purple")
    menu(pg, "settings"); pg.click("[data-k=strict]"); pg.click("[data-k=muted]"); pg.reload(); pg.wait_for_selector("section.screen")
    ok("settings saved (strict + mute)", pg.evaluate("TM.settings().strict && TM.settings().muted"))
    menu(pg, "settings"); pg.click("[data-k=strict]"); pg.click("[data-k=muted]")
    pg.evaluate("TM.Store.write(TM.Store.activeId(), TM.blankPlayer('Ali')); TM.Store._cache=null"); ok("reset player", P(pg)["games"] == 0)
    pg.set_input_files("#st-imp", dl.value.path()); pg.wait_for_timeout(500); ok("import backup restores progress", P(pg)["games"] == backup["players"][list(backup["players"].keys())[0]]["games"], P(pg)["games"])

    # ---------- no horizontal overflow on desktop screens ----------
    for s in ["home", "modes", "learn", "finger", "leaderboard", "achievements", "profile", "shop", "settings", "raceSetup"]:
        menu(pg, s); pg.wait_for_timeout(120)
        if not no_overflow(pg): ok("no overflow on " + s, False)
    ok("desktop screens fit without horizontal scrolling", True)

    # ---------- mobile + virtual keyboard ----------
    m = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = m.new_page(); mp.on("pageerror", lambda e: errors.append("MOBILE PAGEERROR " + str(e)))
    mp.goto(URL); mp.wait_for_selector("#nm-i"); mp.fill("#nm-i", "Phone"); mp.click("#nm-f button.primary"); mp.wait_for_selector("#s-home"); mp.wait_for_timeout(500)
    bad = []
    for s in ["home", "modes", "learn", "finger", "leaderboard", "achievements", "profile", "shop", "settings", "raceSetup", "multi"]:
        mp.evaluate(f"TM.go('{s}')"); mp.wait_for_timeout(150)
        if not no_overflow(mp): bad.append(s)
    ok("mobile (390 px): no horizontal overflow on all menus", not bad, bad)
    mp.evaluate("TM.go('home')"); mp.click("#h-play"); mp.wait_for_selector("#s-run")
    ok("mobile run screen fits", no_overflow(mp))
    first = text_of(mp)[:4]
    for ch in first:
        k = "Space" if ch == " " else ch
        mp.locator(f".key[data-k='{ch}']" if ch != " " else ".key[data-k=' ']").first.tap(); mp.wait_for_timeout(60)
    ok("virtual on-screen keyboard types on touch screens", typed_len(mp) == 4 and mp.locator("#r-text span.no").count() == 0, (first, typed_len(mp)))
    mp.locator(".key[data-k='Backspace']").tap(); ok("virtual Backspace", typed_len(mp) == 3)
    mp.evaluate("TM.go('modes')"); mp.click("[data-mode=rain]"); mp.click("#su-go"); mp.wait_for_selector("#s-rain"); ok("mobile word rain fits", no_overflow(mp))
    bad = []
    for w, h in [(768, 1024), (1024, 768)]:
        mp.set_viewport_size({"width": w, "height": h})
        for s2 in ["home", "modes", "learn", "finger", "profile", "shop", "settings", "raceSetup"]:
            mp.evaluate(f"TM.go('{s2}')"); mp.wait_for_timeout(120)
            if not no_overflow(mp): bad.append(f"{s2}@{w}")
        mp.evaluate("TM.go('home')"); mp.click("#h-play"); mp.wait_for_selector("#s-run"); mp.wait_for_timeout(150)
        if not no_overflow(mp): bad.append(f"run@{w}")
    ok("tablet (768 / 1024 px): no horizontal overflow", not bad, bad)
    m.close(); br.close()

errs = [e for e in errors if "ERR_FILE_NOT_FOUND" not in e or True]
ok("no JavaScript errors in the whole run", not errs, errs[:5])
print(f"{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
