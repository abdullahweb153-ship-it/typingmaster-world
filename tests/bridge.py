"""Test bridge: lets browser tests call the REAL Postgres functions (migration 004) as a signed-in user.
   POST /rpc/<function>  header x-user: <uuid>   body: JSON args  ->  runs  set role authenticated; claims; select fn(...)"""
import json, subprocess, sys, re
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
DB = ["psql", "-h", "/tmp/pg", "-p", "5433", "-U", "postgres", "-d", sys.argv[1] if len(sys.argv) > 1 else "mmtest", "-tAq", "-v", "ON_ERROR_STOP=1"]
def q(sql):
    p = subprocess.run(DB + ["-f", "-"], input=sql, capture_output=True, text=True)
    return p.returncode, p.stdout.strip(), p.stderr.strip()
SIG = {}
def load():
    rc, out, err = q("select json_agg(json_build_object('n',proname,'a',proargnames,'t',(select array_agg(format_type(x,null)) from unnest(proargtypes) x),'s',proretset)) from pg_proc where pronamespace='public'::regnamespace")
    for f in json.loads(out): SIG.setdefault(f["n"], []).append(f)   # a name can be overloaded
load()
def lit(v, typ):
    if v is None: return "NULL"
    if typ.endswith("[]") and isinstance(v, list):
        return "$b$" + "{" + ",".join('"' + str(x).replace("\\", "\\\\").replace('"', '\\"') + '"' for x in v) + "}" + "$b$::" + typ
    s = json.dumps(v) if isinstance(v, (dict, list)) else str(v).lower() if isinstance(v, bool) else str(v)
    tag = "$b$"
    return tag + s + tag + "::" + typ
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "content-type,x-user"); self.send_header("Access-Control-Allow-Methods", "POST,OPTIONS")
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def table(self, uid, a):
        T = {"shop_items", "profiles", "player_inventory", "tournaments"}; C = re.compile(r"[a-z_]+")
        t = a["t"]; op = a["op"]
        if t not in T: return self.reply(404, {"message": "no table"})
        val = lambda v: "NULL" if v is None else "$b${" + ",".join(str(x) for x in v) + "}$b$" if isinstance(v, list) else "$b$" + (json.dumps(v) if isinstance(v, dict) else str(v).lower() if isinstance(v, bool) else str(v)) + "$b$"
        where = " and ".join([k + "::text = " + val(v) for k, v in a.get("f", []) if C.fullmatch(k)] + [k + " ilike " + val(v) for k, v in a.get("il", []) if C.fullmatch(k)]) or "true"
        if op == "select":
            order = ", ".join(k + (" desc" if d else "") for k, d in a.get("ord", []) if C.fullmatch(k))
            sqlq = "select * from public." + t + " where " + where + (" order by " + order if order else "") + (" limit " + str(int(a["lim"])) if a.get("lim") else "")
        elif op == "update":
            sets = ", ".join(k + " = " + val(v) for k, v in a["patch"].items() if C.fullmatch(k))
            sqlq = "update public." + t + " set " + sets + " where " + where + " returning *"
        elif op == "insert":
            r = a["rows"][0]; ks = [k for k in r if C.fullmatch(k)]
            sqlq = "insert into public." + t + " (" + ", ".join(ks) + ") values (" + ", ".join(val(r[k]) for k in ks) + ") returning *"
        else: return self.reply(400, {"message": "op"})
        claims = json.dumps({"sub": uid, "role": "authenticated"}) if re.fullmatch(r"[0-9a-f-]{36}", uid) else ""
        rc, out, err = q("set role " + ("authenticated" if claims else "anon") + ";\nset request.jwt.claims to '" + claims + "';\nwith x as (" + sqlq + ") select coalesce(json_agg(x), '[]') from x;\n")
        if rc != 0 or "ERROR:" in err:
            m = re.search(r"ERROR:\s*(.*)", err); return self.reply(400, {"message": m.group(1) if m else err})
        return self.reply(200, json.loads(out))
    def storage(self, uid, a):
        # runs as the signed-in user, so the real storage.objects policies decide
        if not re.fullmatch(r"[0-9a-f-]{36}", uid or ""): return self.reply(401, {"message": "Not signed in"})
        claims = json.dumps({"sub": uid, "role": "authenticated"})
        bucket = re.sub(r"[^a-z0-9_-]", "", a.get("bucket", "")); path = a.get("path", "").replace("$", "")
        if a.get("op") == "upload":
            sqlq = "insert into storage.objects (bucket_id, name, owner) values ($b$" + bucket + "$b$, $b$" + path + "$b$, '" + uid + "') returning name"
        else:
            sqlq = "select name from storage.objects where bucket_id = $b$" + bucket + "$b$ and name = $b$" + path + "$b$"
        rc, out, err = q("set role authenticated;\nset request.jwt.claims to '" + claims + "';\nwith x as (" + sqlq + ") select coalesce(json_agg(x), '[]') from x;\n")
        if rc != 0 or "ERROR:" in err:
            m = re.search(r"ERROR:\s*(.*)", err); return self.reply(400, {"message": "new row violates row-level security policy" if m and "row-level" in m.group(1) else (m.group(1) if m else err)})
        rows = json.loads(out)
        if a.get("op") == "sign" and not rows: return self.reply(400, {"message": "Object not found"})
        return self.reply(200, rows)
    def do_POST(self):
        if self.path == "/storage":
            return self.storage(self.headers.get("x-user", ""), json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}"))
        if self.path == "/table":
            return self.table(self.headers.get("x-user", ""), json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}"))
        fn = self.path.split("/rpc/")[-1]; uid = self.headers.get("x-user", "")
        args = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
        if fn not in SIG or not re.fullmatch(r"[a-z_]+", fn): return self.reply(404, {"message": "Could not find the function public." + fn})
        f = next((c for c in SIG[fn] if set(args) <= set(c["a"] or [])), SIG[fn][0]); names = f["a"] or []; types = f["t"] or []
        parts = [n + " := " + lit(args[n], types[i]) for i, n in enumerate(names[:len(types)]) if n in args]
        call = "public." + fn + "(" + ", ".join(parts) + ")"
        claims = json.dumps({"sub": uid, "role": "authenticated"}) if re.fullmatch(r"[0-9a-f-]{36}", uid) else ""
        role = "authenticated" if claims else "anon"
        sel = ("select coalesce(json_agg(t), '[]') from " + call + " t") if f["s"] else ("select to_json(" + call + ")")
        rc, out, err = q("set role " + role + ";\nset request.jwt.claims to '" + claims + "';\n" + sel + ";\n")
        if rc != 0 or err.startswith("ERROR") or "ERROR:" in err:
            m = re.search(r"ERROR:\s*(.*)", err); return self.reply(400, {"message": m.group(1) if m else err})
        return self.reply(200, json.loads(out) if out else None)
    def reply(self, code, body):
        b = json.dumps(body).encode(); self.send_response(code); self.cors(); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
ThreadingHTTPServer(("127.0.0.1", 8898), H).serve_forever()
