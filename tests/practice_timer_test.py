# The practice attempt starts on the first typed character, once per round. Uses a fake Supabase client.
import os, subprocess, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/index.html" % srv.server_port
FAKE = """window.CALLS=[]; window.FAIL=false; let n=0;
const q={select(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:null})},then(f){return Promise.resolve({data:[]}).then(f)}};
window.supabase={createClient(){return{ from(){return q}, auth:{getSession(){return Promise.resolve({data:{session:{user:{id:'u',email:'a@b.c'}}}})},onAuthStateChange(){}},
 rpc(name,args){const id=name==='tm_attempt_start'?'attempt-'+(++n):null; CALLS.push({name,args,id});
  const r=window.FAIL?{error:{message:'network down'}}:{data:id||{}}; const p=Promise.resolve(r); return p;}}}};"""
CFG = "window.TM_CONFIG={supabaseUrl:'https://abc.supabase.co',supabaseAnonKey:'anon'};"
res = []
def ok(name, c, x=""): res.append(bool(c)); print(("PASS " if c else "FAIL ") + name + ("" if c else "  " + str(x)))
def starts(g): return g.evaluate("CALLS.filter(c=>c.name==='tm_attempt_start')")
def submits(g): return g.evaluate("CALLS.filter(c=>c.name==='tm_submit_result')")
RUN = "TM.go('run', {mode:'practice', title:'Timer test', text:'abc def ghi', difficulty:'beginner'})"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/tmp/chromium"), args=["--no-sandbox"])
    def page(online):
        ctx = b.new_context(service_workers="block"); g = ctx.new_page(); errs = []
        g.on("pageerror", lambda e: errs.append(str(e)))
        if online:
            g.add_init_script(FAKE)
            g.route("**/config.js", lambda r: r.fulfill(body=CFG, content_type="application/javascript"))
            g.route("**/config.runtime.js", lambda r: r.fulfill(body="", content_type="application/javascript"))
        g.goto(url); g.wait_for_timeout(1500)
        g.evaluate("TM.Store.createProfile ? (TM.Store.player() || TM.Store.createProfile('T')) : 0; TM.closeModal()")
        return g, errs
    g, errs = page(True); g.evaluate("TM.Online.ready()"); g.wait_for_timeout(300)
    g.evaluate(RUN); g.wait_for_timeout(1200)
    ok("opening the practice screen creates no attempt", not starts(g))
    g.keyboard.press("Shift"); g.keyboard.press("Backspace"); g.wait_for_timeout(200)
    ok("Shift and Backspace do not start it", not starts(g))
    g.keyboard.type("a"); g.wait_for_timeout(300)
    ok("first character starts exactly one attempt", len(starts(g)) == 1, starts(g))
    g.wait_for_timeout(1800); g.keyboard.type("bc def ghi", delay=80); g.wait_for_timeout(1000)
    ok("later keys create no more", len(starts(g)) == 1, starts(g))
    s = submits(g)
    ok("completed round submits that attempt id", len(s) == 1 and s[0]["args"]["p_attempt"] == starts(g)[0]["id"], s)
    for mode in ("rain", "race"):
        g.evaluate("TM.go('%s')" % mode); g.wait_for_timeout(800)
        ok("opening %s creates no attempt" % mode, len(starts(g)) == 1, starts(g))
    g.evaluate("TM.go('rain')"); g.wait_for_timeout(500); g.locator("#w-ov button").last.click(); g.wait_for_timeout(500)
    ok("starting word rain creates no attempt", len(starts(g)) == 1, starts(g))
    g.keyboard.type("as"); g.wait_for_timeout(400)
    ok("first word rain character starts one attempt", len(starts(g)) == 2, starts(g))
    # idle before typing must not be billed to the server clock
    g.evaluate("TM.go('rain')"); g.wait_for_timeout(500); g.locator("#w-ov button").last.click(); g.wait_for_timeout(4000); g.keyboard.type("as")
    g.wait_for_function("CALLS.some(c=>c.name==='tm_submit_result' && c.args.p_mode==='rain')", timeout=100000)
    sent = [c for c in submits(g) if c["args"]["p_mode"] == "rain"][-1]["args"]; full = g.evaluate("TM.Store.player().history[0].ms"); aid = starts(g)[-1]["id"]
    ok("word rain submits its own attempt, timed from the first key", sent["p_attempt"] == aid and sent["p_ms"] <= full - 3500, (sent, full))
    n0 = len(starts(g)) - 2
    g.evaluate("window.FAIL=true"); g.evaluate(RUN); g.wait_for_timeout(600); g.keyboard.type("a"); g.wait_for_timeout(2000); g.keyboard.type("bc def ghi", delay=80); g.wait_for_timeout(1200)
    ok("network failure: one try, round still finishes", len(starts(g)) == 3 + n0 and "Saved on this device only" in g.inner_text("body"), starts(g))
    ok("no page errors online", not errs, errs[:2])
    g, errs = page(False); before = g.evaluate("TM.Store.player().games")
    g.evaluate(RUN); g.wait_for_timeout(600); g.keyboard.type("abc def ghi", delay=200); g.wait_for_timeout(1200)
    ok("offline practice saves the game", g.evaluate("TM.Store.player().games") == before + 1)
    ok("no page errors offline", not errs, errs[:2])
    b.close()
srv.shutdown()
print("%d passed, %d failed" % (sum(res), len(res) - sum(res)))
