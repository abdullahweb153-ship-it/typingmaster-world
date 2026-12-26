"""End-to-end test of the admin panel (file://): security, every module, validation, draft → publish → game.
Run: python3 tests/admin_test.py"""
import os, sys, json, time
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ADMIN = "file://" + ROOT + "/admin.html"; GAME = "file://" + ROOT + "/index.html"
passed = failed = 0; errors = []
def ok(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)
def mod(pg, n): pg.click(f"[data-m='{n - 1}']"); pg.wait_for_timeout(200)
def toast(pg): return pg.inner_text("#toasts")
def le_add(pg, scope, values):
    pg.click(scope + " .le-add")
    for k, v in values.items():
        el = pg.locator("#le-" + k)
        tag = el.evaluate("e=>e.tagName+':'+e.type")
        if tag.startswith("SELECT"): el.select_option(str(v))
        elif tag.endswith("checkbox"): el.set_checked(bool(v))
        else: el.fill(str(v))
    pg.click(".le-f button.primary"); pg.wait_for_timeout(150)
    return pg.inner_text(".le-err") if pg.locator(".le-err").count() else ""
def draft(pg): return pg.evaluate("JSON.parse(localStorage.getItem('tm_content_draft')||'null')")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    g = ctx.new_page(); g.goto(GAME); g.wait_for_selector("#nm-i"); g.fill("#nm-i", "Zara"); g.click("#nm-f button.primary"); g.wait_for_selector("#s-home")
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(ADMIN); pg.wait_for_selector("#lg-u")

    # ---------- security ----------
    src = "".join(open(os.path.join(ROOT, f)).read() for f in ["js/admin/admin.js", "js/admin/modules.js", "config.js", "admin.html"])
    ok("no admin username/password in the source code", "password:" not in src.lower().replace(" ", "") and "Secret123" not in src)
    ok("first visit: create the first admin", "Create the first admin" in pg.inner_text("body"))
    pg.fill("#lg-u", "boss"); pg.fill("#lg-p", "abc"); pg.fill("#lg-p2", "abc"); pg.click("#lg button"); pg.wait_for_timeout(300); ok("weak password refused", "at least 8 characters" in pg.inner_text("#lg-e"))
    pg.fill("#lg-p", "Strong123"); pg.fill("#lg-p2", "Strong124"); pg.click("#lg button"); pg.wait_for_timeout(300); ok("password mismatch refused", "do not match" in pg.inner_text("#lg-e"))
    pg.fill("#lg-p2", "Strong123"); pg.click("#lg button"); pg.wait_for_selector(".ad-side", timeout=8000)
    acc = pg.evaluate("JSON.parse(localStorage.getItem('tm_admins'))")["list"][0]
    ok("password stored only as PBKDF2 hash + salt", "Strong123" not in json.dumps(acc) and len(acc["hash"]) == 64 and len(acc["salt"]) == 32 and acc["role"] == "owner")
    ok("25 admin modules", pg.locator("[data-m]").count() == 25)
    pg.click("[data-m]:has-text('Security history')"); pg.wait_for_timeout(300)
    ok("security history lists the sign-in", "signed_in" in pg.inner_text("#app, body"))
    pg.click("[data-m]:has-text('Backup & Restore')"); pg.wait_for_timeout(300)
    import json
    pg.click("#bk-exp"); pg.fill("#bk-pass", "correct horse battery")
    with pg.expect_download() as dlx: pg.click("#bk-ok")
    encp = dlx.value.path(); env = json.load(open(encp))
    ok("admin backup is encrypted", env["kind"] == "encrypted-backup" and "published" not in env)
    def restore(pw):
        pg.set_input_files("#bk-imp", encp); pg.fill("#bk-pass", pw); pg.click("#bk-ok"); pg.wait_for_timeout(1500)
        r = pg.locator("#cf-yes").count() > 0; pg.evaluate("TM.closeModal(); document.querySelector('#bk-imp').value=''"); return r
    ok("admin restore refuses wrong passphrase", not restore("wrong passphrase"))
    ok("admin restore accepts right passphrase", restore("correct horse battery"))
    pg.click("[data-m='20']"); pg.wait_for_timeout(300)
    ok("scheduler module (21) renders", pg.is_visible("text=Scheduled publishing"))
    ok("local scheduler publishes a due schedule", pg.evaluate("""(() => { const past = new Date(Date.now() - 60000).toISOString();
        TM.ls.set('tm_schedule_local', [{ id: 'x1', at: past, data: { v: 7 } }]); const r = TM.Admin.applyDueLocal();
        return r === true && TM.ls.get('tm_content_published').by === 'scheduled' && TM.ls.get('tm_content_published').data.v === 7 && TM.ls.get('tm_schedule_local', []).length === 0; })()"""))
    pg.reload(); pg.wait_for_selector(".ad-side"); ok("session survives reload", True)
    pg.click("#ad-out"); pg.wait_for_selector("#lg-u"); ok("sign out returns to login", "Admin sign in" in pg.inner_text("body"))
    for i in range(2): pg.fill("#lg-u", "boss"); pg.fill("#lg-p", "wrong" + str(i)); pg.click("#lg button"); pg.wait_for_timeout(450)
    pg.fill("#lg-p", "Strong123"); pg.click("#lg button"); pg.wait_for_timeout(500)
    ok("2 wrong passwords lock the login for 30 seconds (even the right one)", "Too many failed attempts" in pg.inner_text("#lg-e") and "30 seconds" in pg.inner_text("#lg-e"), pg.inner_text("#lg-e"))
    pg.evaluate("localStorage.setItem('tm_admin_lock', JSON.stringify({fails:0, until:0}))")
    pg.fill("#lg-p", "Strong123"); pg.click("#lg button"); pg.wait_for_selector(".ad-side"); ok("login after the lock", True)
    pg.evaluate("const s=JSON.parse(sessionStorage.getItem('tm_admin_session')); s.last=Date.now()-31*60*1000; sessionStorage.setItem('tm_admin_session', JSON.stringify(s))")
    pg.reload(); pg.wait_for_timeout(400); ok("session expires after 30 idle minutes", pg.locator("#lg-u").count() == 1)
    pg.fill("#lg-u", "boss"); pg.fill("#lg-p", "Strong123"); pg.click("#lg button"); pg.wait_for_selector(".ad-side")

    # ---------- 6 words ----------
    mod(pg, 6); ok("words module lists 60 beginner words", "60" in pg.inner_text("#tl .badge"))
    ok("valid word added", le_add(pg, "#tl", {"text": "galaxy"}) == "" and "galaxy" in draft(pg)["words"]["beginner"])
    e = le_add(pg, "#tl", {"text": "two words"}); ok("word with a space refused", "one word" in e, e); pg.click("#modal [data-close]")
    e = le_add(pg, "#tl", {"text": "café"}); ok("non-keyboard characters refused", "normal keyboard" in e, e); pg.click("#modal [data-close]")
    e = le_add(pg, "#tl", {"text": "galaxy"}); ok("duplicate refused", "already exists" in e, e); pg.click("#modal [data-close]")
    pg.click("#tl .le-bulk"); pg.fill("#bk", "orbit\nnebula\nbad word\n"); pg.click("#bk-ok"); pg.wait_for_timeout(200)
    ok("bulk add: 2 added, 1 skipped", "Added 2, skipped 1" in toast(pg) and "nebula" in draft(pg)["words"]["beginner"])
    pg.fill("#tl .le-q", "orbit"); pg.wait_for_timeout(150); pg.click("#tl [data-rm]"); pg.click("#cf-yes"); pg.wait_for_timeout(150); ok("search + delete", "orbit" not in draft(pg)["words"]["beginner"])
    ok("unpublished-changes badge", "Unpublished" in pg.inner_text("#ad-state"))
    g.reload(); g.wait_for_selector("section.screen"); ok("draft is NOT visible to players before publishing", "galaxy" not in g.evaluate("TM.content().words.beginner"))

    # ---------- 7, 8 sentences, paragraphs ----------
    mod(pg, 7); ok("sentence added", le_add(pg, "#tl", {"text": "Admins can add new sentences easily."}) == "")
    e = le_add(pg, "#tl", {"text": "short"}); ok("too-short sentence refused", "10" in e, e); pg.click("#modal [data-close]")
    mod(pg, 8); pg.click("#tg [data-g=hard]"); ok("paragraph edit", pg.locator("#tl [data-ed]").count() == 4)
    pg.click("#tl [data-ed='0']"); pg.fill("#le-text", "A brand new hard paragraph written by the admin. It has enough words, numbers like 42, and punctuation; it should be accepted without any problem at all."); pg.click(".le-f button.primary"); pg.wait_for_timeout(150)
    ok("paragraph saved", draft(pg)["paragraphs"]["hard"][0].startswith("A brand new hard paragraph"))

    # ---------- 4 modes ----------
    mod(pg, 4); pg.uncheck("[data-en=rain]"); pg.fill("#gm-time-d", "15, 45"); pg.fill("#gm-race-pace", "50"); pg.click("#gm-save"); pg.wait_for_timeout(150)
    dd = draft(pg)["settings"]["modes"]; ok("mode disabled + timers + pace saved", dd["rain"]["enabled"] is False and dd["time"]["durations"] == [15, 45] and dd["race"]["paceWpm"] == 50)
    pg.fill("#gm-time-d", "5"); pg.click("#gm-save"); pg.wait_for_timeout(150); ok("invalid timer refused", "between 10 and 600" in toast(pg))

    # ---------- 5 levels ----------
    mod(pg, 5); pg.fill("#lv-n", "5"); pg.click("#lv-save"); pg.wait_for_timeout(150); ok("level count below 10 refused", "between 10 and 300" in toast(pg))
    pg.fill("#lv-n", "120"); pg.fill("#df-a", "2"); pg.click("#lv-save"); pg.wait_for_timeout(150); ok("levels 120 + difficulty saved", draft(pg)["settings"]["levels"]["count"] == 120 and draft(pg)["settings"]["difficulty"]["advanced"] == 2)
    ok("level preview table", pg.locator("#lv-prev tr").count() > 10)

    # ---------- 9 finger lessons ----------
    mod(pg, 9); ok("finger lesson added", le_add(pg, "#fl", {"id": "homex", "title": "Home row extra", "keys": "asdf", "text": "asdf fdsa sad dad"}) == "" and draft(pg)["fingerLessons"][-1]["id"] == "homex")
    e = le_add(pg, "#fl", {"id": "homex", "title": "Dup", "keys": "a", "text": "aaaaa"}); ok("duplicate lesson id refused", "already used" in e, e); pg.click("#modal [data-close]")

    # ---------- 10 rewards + missions ----------
    mod(pg, 10); pg.fill("#rw-x", "1"); pg.fill("#rw-l", "5, 10, 20"); pg.click("#rw-save"); pg.wait_for_timeout(150)
    ok("rewards saved", draft(pg)["settings"]["rewards"]["xpPerChar"] == 1 and draft(pg)["settings"]["rewards"]["dailyLogin"] == [5, 10, 20])
    ok("mission added", le_add(pg, "#rw-m", {"id": "chars2k", "title": "Type 2000 characters", "stat": "chars", "goal": 2000, "coins": 60}) == "" and len(draft(pg)["settings"]["missions"]) == 5)

    # ---------- 12 achievements ----------
    mod(pg, 12); ok("achievement added", le_add(pg, "#ac", {"id": "speed100", "title": "Hundred Club", "desc": "Reach 100 WPM", "icon": "1f680", "stat": "bestWpm", "value": 100, "coins": 500}) == "" and draft(pg)["achievements"][-1]["rule"] == "bestWpm>=100")

    # ---------- 13 daily ----------
    today = pg.evaluate("TM.today()"); mod(pg, 13)
    ok("daily text scheduled", le_add(pg, "#dc", {"date": today, "text": "Today the admin chose this special daily challenge text.", "coins": 99, "xp": 150}) == "")

    # ---------- 15 game settings, 16 theme, 17 sound, 18 announcements ----------
    mod(pg, 15); pg.uncheck("#gs-h"); pg.fill("#gs-fs", "34"); pg.click("#gs-save"); pg.wait_for_timeout(100); ok("game settings saved", draft(pg)["settings"]["playerDefaults"]["fontSize"] == 34 and draft(pg)["settings"]["playerDefaults"]["showHands"] is False)
    mod(pg, 16); pg.locator("[data-c=accent]").evaluate("e=>{e.value='#ff3366';e.dispatchEvent(new Event('input'))}")
    ok("theme live preview", pg.evaluate("document.getElementById('th-prev').style.getPropertyValue('--accent')") == "#ff3366")
    pg.click("#th-save"); pg.wait_for_timeout(100); ok("theme colour saved", draft(pg)["themes"][0]["colors"]["accent"] == "#ff3366")
    mod(pg, 17); pg.fill("#sm-s", "0.3"); pg.select_option("#sm-k", "typewriter"); pg.click("#sm-save"); pg.wait_for_timeout(100); ok("sound defaults saved", draft(pg)["settings"]["audio"]["keySound"] == "typewriter")
    mod(pg, 18); ok("announcement added", le_add(pg, "#an", {"text": "Weekend tournament starts Saturday!", "type": "event", "active": True}) == "")

    # ---------- publish -> game ----------
    pg.click("#ad-pub"); pg.wait_for_timeout(400); ok("publish succeeds", "Published" in pg.inner_text("#ad-state") and "Published!" in toast(pg))
    g.reload(); g.wait_for_selector("section.screen"); g.evaluate("TM.go('home')"); g.wait_for_selector("#s-home")
    ok("game: announcement banner", "Weekend tournament" in g.inner_text(".banner"))
    ok("game: new word + sentence + paragraph live", g.evaluate("TM.content().words.beginner.includes('galaxy') && TM.content().sentences.easy.includes('Admins can add new sentences easily.') && TM.content().paragraphs.hard[0].startsWith('A brand new')"))
    ok("game: theme colour changed", g.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == "#ff3366")
    ok("game: 120 levels", "/ 120" in g.inner_text(".hero"))
    g.evaluate("TM.go('modes')"); g.wait_for_selector("#s-modes"); ok("game: Word Rain disabled", g.locator("[data-mode=rain].off").count() == 1)
    g.click("[data-mode=time]"); ok("game: time attack durations 15 / 45", g.locator("[data-seg=dur] button").all_inner_texts() == ["15 seconds", "45 seconds"]); g.click("#modal [data-close]")
    g.evaluate("TM.startMode('daily')"); g.wait_for_selector("#s-run"); ok("game: scheduled daily text", "admin chose this special" in g.evaluate("[...document.querySelectorAll('#r-text span')].map(s=>s.textContent).join('')"))
    g.evaluate("TM.go('finger')"); ok("game: new finger lesson", g.locator("[data-fl=homex]").count() == 1)
    g.evaluate("TM.go('achievements')"); ok("game: new achievement", "Hundred Club" in g.inner_text("#s-achievements"))
    g.evaluate("TM.go('shop')"); ok("game: new mission + login rewards", "Type 2000 characters" in g.inner_text("#s-shop") and "Day 3: 20" in g.inner_text("#s-shop"))

    # ---------- player data modules ----------
    g.evaluate("const p=TM.Store.player(); p.games=3; p.bestWpm=77; p.bests={practice:77}; p.history=[{mode:'practice',label:'Typing Practice',wpm:77,acc:96,chars:300,ms:60000,xp:10,coins:5,at:Date.now()}]; TM.Store.save()")
    mod(pg, 1); ok("dashboard analytics: player + games + activity log", "Zara" in pg.inner_text("#ad-body") and "Published content" in pg.inner_text("#ad-body"))
    mod(pg, 2); pg.click("[data-pe]"); pg.fill("#pe-c", "-5"); pg.click("#pe-ok"); pg.wait_for_timeout(100); ok("negative coins refused", "between 0" in pg.inner_text("#pe-e"))
    pg.fill("#pe-c", "777"); pg.click("#pe-ok"); pg.wait_for_timeout(150); ok("player coins edited", g.evaluate("TM.Store._cache=null; TM.Store.player().coins") == 777)
    mod(pg, 11); pg.fill("#cm-n", "100"); pg.click("#cm button"); pg.wait_for_timeout(150); ok("coins management: +100", g.evaluate("TM.Store._cache=null; TM.Store.player().coins") == 877)
    mod(pg, 14); ok("leaderboard lists Zara 77", "77" in pg.inner_text("#ad-body")); pg.click("[data-rm]"); pg.wait_for_timeout(150); ok("leaderboard score removed", g.evaluate("TM.Store._cache=null; TM.Store.player().bestWpm") == 0)
    mod(pg, 19); ok("reports per mode", "Practice" in pg.inner_text("#ad-body"))
    with pg.expect_download() as dl: pg.click("#rp-csv")
    ok("CSV export", open(dl.value.path()).read().startswith("player,mode,wpm"))
    mod(pg, 2); pg.click("[data-pr]"); pg.click("#cf-yes"); pg.wait_for_timeout(150); ok("reset player progress", g.evaluate("TM.Store._cache=null; TM.Store.player().games") == 0)

    # ---------- 3 admin accounts ----------
    mod(pg, 3); pg.fill("#na-u", "helper"); pg.fill("#na-p", "Helper123"); pg.click("#na button"); pg.wait_for_timeout(2500); ok("owner adds an admin", "helper" in pg.inner_text("#ad-body"))
    pg.fill("#cp-o", "nope"); pg.fill("#cp-n", "Strong456"); pg.click("#cp button"); pg.wait_for_timeout(2500); ok("change password needs the current one", "Current password is wrong" in toast(pg))
    pg.fill("#cp-o", "Strong123"); pg.fill("#cp-n", "Strong456"); pg.click("#cp button"); pg.wait_for_timeout(3000); ok("password changed", "Password changed" in toast(pg))
    pg.click("#ad-out"); pg.wait_for_selector("#lg-u"); pg.fill("#lg-u", "helper"); pg.fill("#lg-p", "Helper123"); pg.click("#lg button"); pg.wait_for_selector(".ad-side")
    mod(pg, 3); ok("normal admin cannot manage admins", pg.locator("#na").count() == 0 and "Only owners" in pg.inner_text("#ad-body"))

    # ---------- 20 backup / restore, discard ----------
    mod(pg, 20)
    pg.click("#bk-exp")
    with pg.expect_download() as dl2: pg.click("#bk-ok")
    bk = json.load(open(dl2.value.path())); ok("backup without admin hashes by default", bk["kind"] == "admin-backup" and "admins" not in bk and bk["published"]["data"]["words"]["beginner"][-1] in ("galaxy", "nebula"))
    pg.click("#bk-reset"); pg.click("#cf-yes"); pg.wait_for_timeout(150); ok("reset content to defaults (draft)", "galaxy" not in draft(pg)["words"]["beginner"] and "Unpublished" in pg.inner_text("#ad-state"))
    pg.click("#ad-discard"); pg.click("#cf-yes"); pg.wait_for_timeout(200); ok("discard draft", pg.evaluate("localStorage.getItem('tm_content_draft')") is None)
    pg.evaluate("localStorage.removeItem('tm_content_published')"); mod(pg, 20); pg.set_input_files("#bk-imp", dl2.value.path()); pg.wait_for_timeout(300); pg.click("#cf-yes"); pg.wait_for_timeout(300)
    ok("restore backup brings content back", pg.evaluate("JSON.parse(localStorage.getItem('tm_content_published')).data.words.beginner.includes('galaxy')"))
    br.close()
ok("no JavaScript errors in the admin panel", not errors, errors[:5])
print(f"{passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
