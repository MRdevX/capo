#!/usr/bin/env python3
"""Read-only check: does the diff against <base> break a consumer of this repo's contract files?

Usage (from the provider's checkout or worktree):
  python3 -I contract-check.py <base> --contract <glob> [--contract ...] [--consumer <dir> ...]
  python3 -I contract-check.py --selftest
Compares <base> with the working tree, so uncommitted edits count. Contract files and consumers
come from the project's Consumers fact. Per changed contract file it reports what broke:
  .proto      removed or renamed rpc, message, enum or field; changed field number or type; a
              required field added
  routes      a removed (method, path): decorators, router calls, OpenAPI paths. A rename, a new
              method, a new prefix or version all show as the old route removed
  shapes      class, interface or type fields: removed, retyped, or a new required request field
  exports     a removed exported symbol (JS/TS export, top-level Python def or class, Go func or type)
  JSON, YAML  a removed key, a name added to a `required` list (schemas, payloads, CI templates)
and greps every consumer checkout for uses of what was removed or renamed.
Verdict per finding: BLOCK (breaking, a consumer uses it), WARN (breaking, no use found in the
checkouts given), OK (additive). Exit code: 2 BLOCK, 1 WARN, 0 OK, 3 the base, a contract glob or
a consumer dir does not exist (an empty tree is never OK).
"""
import argparse, json, os, re, subprocess, sys

SKIP_DIRS = {".git", "node_modules", "vendor", "dist", "build", "target", ".venv", "coverage", ".next"}
REQUEST = re.compile(r"(Request|Input|Body|Params|Query|Payload|Command|Dto|DTO)$")
VERBS = "get|post|put|patch|delete|head|options|all"

def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).stdout

def glob_re(glob):
    glob = glob.rstrip("/") + ("/**" if not re.search(r"[*?]", glob) and "." not in os.path.basename(glob.rstrip("/")) else "")
    out = re.escape(glob).replace(r"\*\*/", "(.*/)?").replace(r"\*\*", ".*").replace(r"\*", "[^/]*").replace(r"\?", "[^/]")
    return re.compile(out + "$")

def variants(name):
    words = re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+", name) or [name]
    low = [w.lower() for w in words]
    return {name, "_".join(low), low[0] + "".join(w.capitalize() for w in low[1:])}

def distinct(name):
    return len(name) >= 6 or bool(re.search(r"[a-z][A-Z]|_", name))

def statements(text):
    text = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), text, flags=re.S)
    buf, start, line = "", 1, 1
    for ch in re.sub(r"//[^\n]*", "", text):
        if ch in "{};":
            yield buf.strip(), ch, start
            buf = ""
        else:
            if not buf.strip() and not ch.isspace():
                start = line
            buf += ch
        line += ch == "\n"

def parse_proto(path, text, rpcs, types):
    stack = []
    for stmt, end, line in statements(text):
        if end == "}":
            stack and stack.pop()
            continue
        r = re.match(r"rpc\s+(\w+)\s*\(\s*(?:stream\s+)?([\w.]+)\s*\)\s*returns\s*\(\s*(?:stream\s+)?([\w.]+)", stmt)
        if r:
            rpcs[r.group(1)] = (r.group(2).split(".")[-1], r.group(3).split(".")[-1], path, line)
        if end == "{":
            m = re.match(r"(message|enum)\s+(\w+)", stmt)
            if m:
                types[m.group(2)] = {"kind": m.group(1), "at": (path, line), "fields": {}}
            stack.append(m.group(2) if m else stack[-1] if stmt.startswith("oneof") and stack else None)
            continue
        owner = stack[-1] if stack else None
        if owner is None or stmt.startswith(("option", "reserved", "extensions")):
            continue
        f = re.match(r"(required\s+|optional\s+|repeated\s+)?(map\s*<[^>]+>|[\w.]+)\s+(\w+)\s*=\s*(-?\d+)", stmt)
        e = re.match(r"(\w+)\s*=\s*(-?\d+)", stmt)
        if f:
            label = (f.group(1) or "").strip()
            kind = ("repeated " if label == "repeated" else "") + re.sub(r"\s+", "", f.group(2))
            types[owner]["fields"][f.group(3)] = (f.group(4), kind, line, label == "required")
        elif e:
            types[owner]["fields"][e.group(1)] = (e.group(2), "enum value", line, False)

def reach(names, types):
    seen, todo = set(), list(names)
    while todo:
        t = todo.pop()
        if t in seen or t not in types:
            continue
        seen.add(t)
        for _, kind, _, _ in types[t]["fields"].values():
            todo += [part.split(".")[-1] for part in re.split(r"[<>,\s]+", kind)]
    return seen

def diff_proto(old, new, found):
    (old_rpcs, old_types), (new_rpcs, new_types) = old, new
    callers = lambda t: {v for n, r in old_rpcs.items() if t in reach(r[:2], old_types) for v in variants(n)} | {t}
    for name, (req, res, path, line) in sorted(old_rpcs.items()):
        if name not in new_rpcs:
            found.append((path, line, f"rpc `{name}` removed", variants(name)))
        elif new_rpcs[name][:2] != (req, res):
            found.append((path, line, f"rpc `{name}` ({req}) -> ({res}) is now ({new_rpcs[name][0]}) -> ({new_rpcs[name][1]})", variants(name)))
    for name in sorted(set(new_rpcs) - set(old_rpcs)):
        found.append((new_rpcs[name][2], new_rpcs[name][3], f"rpc `{name}` added", None))
    for t, spec in sorted(old_types.items()):
        path = spec["at"][0]
        if t not in new_types:
            found.append((path, spec["at"][1], f"{spec['kind']} `{t}` removed", callers(t)))
            continue
        fields = new_types[t]["fields"]
        by_number = {v[0]: k for k, v in fields.items()}
        for f, (number, kind, line, _) in sorted(spec["fields"].items()):
            if f not in fields:
                change = f"renamed to `{by_number[number]}`" if number in by_number else "removed"
            elif fields[f][0] != number:
                change = f"number {number} is now {fields[f][0]}"
            elif fields[f][1] != kind:
                change = f"type `{kind}` is now `{fields[f][1]}`"
            else:
                continue
            found.append((path, line, f"`{t}.{f}` = {number}: {change}", callers(t)))
        old_numbers = {v[0] for v in spec["fields"].values()}
        for f, (number, kind, line, required) in sorted(fields.items()):
            if f not in spec["fields"] and number not in old_numbers:
                found.append((new_types[t]["at"][0], line, f"`{t}.{f}` = {number} added" + (" as required" if required else ""), callers(t) if required else None))
    for t in sorted(set(new_types) - set(old_types)):
        found.append((*new_types[t]["at"], f"{new_types[t]['kind']} `{t}` added", None))

# --- routes, shapes, exports, keys: each returns {name: (line, detail)} ----------------------------
def yaml_keys(text):
    keys, stack = {}, []
    for number, raw in enumerate(text.splitlines(), 1):
        m = re.match(r"^(\s*(?:-\s+)?)(?:(['\"]?)([^\s'\"#:][^'\"#:]*)\2\s*:(?:\s|$)|(-\s+)['\"]?([^'\"#]+?)['\"]?\s*$)", raw)
        if not m:
            continue
        indent = len(m.group(1)) + (0 if m.group(3) else len(m.group(4) or ""))
        while stack and stack[-1][0] >= indent:
            stack.pop()
        parent = ".".join(k for _, k in stack)
        if m.group(3):
            stack.append((indent, m.group(3)))
            keys[(parent + "." if parent else "") + m.group(3)] = (number, "")
        elif stack and stack[-1][1] == "required":
            keys[f"{parent}[{m.group(5).strip()}]"] = (number, "")
    return keys

def json_keys(text):
    keys, lines = {}, text.splitlines()
    def walk(node, path):
        if isinstance(node, dict):
            for k, v in node.items():
                here = f"{path}.{k}" if path else k
                keys[here] = (next((i for i, l in enumerate(lines, 1) if f'"{k}"' in l), 1), "")
                walk(v, here)
        elif isinstance(node, list):
            for item in node:
                if path.endswith("required") and isinstance(item, str):
                    keys[f"{path}[{item}]"] = (next((i for i, l in enumerate(lines, 1) if f'"{item}"' in l), 1), "")
                walk(item, path)
    try:
        walk(json.loads(text), "")
    except ValueError:
        pass
    return keys

def routes(path, text, keys):
    found = {}
    for key, (line, _) in keys.items():  # OpenAPI: paths./orders/{id}.get
        m = re.match(rf"paths\.(/[^.]*)\.({VERBS})$", key)
        if m:
            found[f"{m.group(2).upper()} {m.group(1)}"] = (line, m.group(1))
    if path.endswith((".json", ".yaml", ".yml")):
        return found
    prefix, version = "", ""
    for number, raw in enumerate(text.splitlines(), 1):
        c = re.search(r"@Controller\(\s*(.*)", raw)
        if c:
            prefix = (re.search(r"(?:path:\s*)?['\"`]([^'\"`]*)['\"`]", c.group(1)) or [0, ""])[1]
            version = (re.search(r"version:\s*['\"`]([^'\"`]+)", c.group(1)) or [0, ""])[1]
        v = re.search(r"@Version\(\s*['\"`]([^'\"`]+)", raw)
        d = re.search(rf"@({VERBS})\(\s*(?:['\"`]([^'\"`]*)['\"`])?", raw, re.I)
        call = re.search(rf"(?:\.|^\s*)({VERBS})\s*\(?\s*['\"`](/?[^'\"`\s]*)['\"`]", raw)
        if d and re.match(r"\s*@", raw):
            use = v.group(1) if v else version
            full = "/" + "/".join(p.strip("/") for p in (f"v{use}" if use else "", prefix, d.group(2) or "") if p.strip("/"))
            found[f"{d.group(1).upper()} {full}"] = (number, full)
        elif call and "/" in call.group(2):
            found[f"{call.group(1).upper()} {call.group(2)}"] = (number, call.group(2))
        g = re.search(r"setGlobalPrefix\(\s*['\"`]([^'\"`]+)", raw)
        if g:
            found[f"PREFIX /{g.group(1).strip('/')}"] = (number, "/" + g.group(1).strip("/"))
    return found

def shapes(text):
    found, owner, depth = {}, None, 0
    for number, raw in enumerate(text.splitlines(), 1):
        m = re.match(r"\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:class|interface|type)\s+(\w+)[^;]*\{\s*$", raw)
        if m and depth == 0:
            owner = m.group(1)
        elif owner and depth == 1:
            f = re.match(r"\s*(?:(?:public|readonly|declare|static)\s+)*([A-Za-z_]\w*)([?!]?)\s*:\s*([^=;]+)", raw)
            if f and not re.match(r"\s*(private|protected|#)", raw):
                found[f"{owner}.{f.group(1)}"] = (number, ("optional " if f.group(2) == "?" else "") + f.group(3).strip().rstrip(","))
        depth += raw.count("{") - raw.count("}")
        if depth <= 0:
            owner, depth = None, 0
    return found

def exports(path, text):
    found = {}
    patterns = [r"^export\s+(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+(\w+)",
                r"^(?:module\.)?exports\.(\w+)\s*="]
    if path.endswith(".py"):
        patterns = [r"^(?:async\s+)?(?:def|class)\s+([A-Za-z]\w*)"]
    if path.endswith(".go"):
        patterns = [r"^func\s+(?:\([^)]*\)\s*)?([A-Z]\w*)", r"^type\s+([A-Z]\w*)"]
    for number, raw in enumerate(text.splitlines(), 1):
        for pattern in patterns:
            m = re.match(pattern, raw)
            if m:
                found[m.group(1)] = (number, "")
        for group in re.findall(r"^export\s+(?:type\s+)?\{([^}]*)\}", raw):
            for item in group.split(","):
                if item.strip():
                    found[item.split(" as ")[-1].strip()] = (number, "")
    return found

def diff_file(path, old, new, found):
    structured = path.endswith((".json", ".yaml", ".yml"))
    keys = [(json_keys if path.endswith(".json") else yaml_keys)(t) if structured else {} for t in (old, new)]
    old_routes, new_routes = routes(path, old, keys[0]), routes(path, new, keys[1])
    for name, (line, full) in sorted(old_routes.items()):
        if name not in new_routes:
            fixed = "/".join(re.split(r"/[:{<]", full)[0].strip("/").split("/"))
            found.append((path, line, f"route `{name}` removed or changed", {fixed} if len(fixed) >= 4 else set()))
    for name in sorted(set(new_routes) - set(old_routes)):
        found.append((path, new_routes[name][0], f"route `{name}` added", None))
    if structured:
        for key, (line, _) in sorted(keys[0].items()):
            last = re.split(r"[.\[]", key.rstrip("]"))[-1]
            if key not in keys[1] and not (old_routes and key.startswith("paths.")) and "[" not in key:
                found.append((path, line, f"key `{key}` removed", {last} if distinct(last) else set()))
        for key, (line, _) in sorted(keys[1].items()):
            if key not in keys[0] and "[" in key:
                found.append((path, line, f"`{key}` is now required", {key[key.index("[") + 1:-1]}))
        return
    old_shapes, new_shapes = shapes(old), shapes(new)
    for name, (line, kind) in sorted(old_shapes.items()):
        owner, field = name.split(".")
        needles = {owner} | ({field} if distinct(field) else set())
        if name not in new_shapes:
            found.append((path, line, f"field `{name}` removed", needles))
        elif new_shapes[name][1] != kind:
            found.append((path, line, f"field `{name}`: `{kind}` is now `{new_shapes[name][1]}`", needles))
    for name, (line, kind) in sorted(new_shapes.items()):
        owner = name.split(".")[0]
        if name not in old_shapes and any(k.startswith(owner + ".") for k in old_shapes):
            required = REQUEST.search(owner) and not kind.startswith("optional ")
            found.append((path, line, f"field `{name}` added" + (" as a required request field" if required else ""), {owner} if required else None))
    old_exports, new_exports = exports(path, old), exports(path, new)
    for name, (line, _) in sorted(old_exports.items()):
        if name not in new_exports:
            found.append((path, line, f"exported `{name}` removed", {name} if len(name) >= 4 else set()))

def consumer_files(root):  # tracked files of a git checkout (no installed packages or ignored files), else a walk
    listed = subprocess.run(["git", "-C", root, "ls-files", "-z"], capture_output=True, text=True)
    walk = (os.path.relpath(os.path.join(d, n), root) for d, _, files in os.walk(root) for n in files)
    names = listed.stdout.split("\0") if listed.returncode == 0 else walk
    return [os.path.join(root, f) for f in names if f and not SKIP_DIRS & set(f.split(os.sep))]

def uses(consumers, needles):
    """{needle: ["repo/path:line", ...]} over every consumer checkout, one pass per file."""
    hits = {}
    if not needles: return hits
    ordered = sorted(needles, key=len, reverse=True)
    pattern = re.compile("|".join(re.escape(n) if "/" in n else rf"(?<![\w]){re.escape(n)}(?![\w])" for n in ordered))
    for root in consumers:
        for full in consumer_files(root):
            name = os.path.basename(full)
            skip = name.endswith((".lock", ".min.js", ".map", ".pb.go")) or name.startswith(".env")
            if skip or not os.path.isfile(full) or os.path.getsize(full) > 1_000_000: continue
            with open(full, errors="ignore") as handle:
                for number, line in enumerate(handle, 1):
                    for match in pattern.findall(line):
                        hits.setdefault(match, []).append(f"{os.path.basename(os.path.abspath(root))}/{os.path.relpath(full, root)}:{number}")
    return hits

def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("base")
    ap.add_argument("--contract", action="append", default=[])
    ap.add_argument("--consumer", action="append", default=[])
    a = ap.parse_args(argv)
    stop = lambda message: (print(f"contract-check: {message}", file=sys.stderr), sys.exit(3))
    if not git("rev-parse", "--verify", "-q", f"{a.base}^{{commit}}").strip():
        stop(f"unknown base ref: {a.base}")
    if not a.contract:
        stop("no --contract given: name the contract files from the Consumers fact")
    for consumer in a.consumer:
        os.path.isdir(consumer) or stop(f"consumer dir not found: {consumer} (not checked is not OK; clone it or fix the Consumers fact)")
    before = [f for f in git("ls-tree", "-r", "--name-only", a.base).splitlines() if f]
    after = [f for f in git("ls-files", "-co", "--exclude-standard").splitlines() if os.path.isfile(f)]
    contract = set()
    for glob in a.contract:
        matched = {f for f in before + after if glob_re(glob).match(f)}
        matched or stop(f"contract path matches no file at {a.base} or now: {glob} (moved? fix the Consumers fact)")
        contract |= matched
    read = lambda f: open(f, errors="ignore").read() if os.path.isfile(f) else ""
    texts = {f: (git("show", f"{a.base}:{f}") if f in before else "", read(f)) for f in sorted(contract)}
    changed = [f for f, (old, new) in texts.items() if old != new]
    found = []
    if any(f.endswith(".proto") for f in changed):
        sides = ({}, {}), ({}, {})
        for f, pair in texts.items():
            if f.endswith(".proto"):
                for side, text in zip(sides, pair):
                    parse_proto(f, text, *side)
        diff_proto(*sides, found)
    for f in changed:
        if not f.endswith(".proto"):
            diff_file(f, *texts[f], found)
            if not texts[f][1]:
                found.append((f, 1, "contract file removed or moved", {os.path.basename(f)}))
    hits = uses(a.consumer, {n for *_, needles in found if needles for n in needles})
    worst, order = "OK", ["OK", "WARN", "BLOCK"]
    lines = []
    for path, line, change, needles in found:
        where = sorted({h for n in needles or () for h in hits.get(n, [])})
        verdict = "OK" if needles is None else "BLOCK" if where else "WARN"
        worst = max(worst, verdict, key=order.index)
        note = "" if needles is None or where else " (no consumer given)" if not a.consumer else " (name too generic to search)" if not needles else " (no use found)"
        lines.append(f"{verdict:<5} {path}:{line}  {change}{note}")
        lines += [f"      {h}" for h in where[:5]] + ([f"      ... {len(where) - 5} more"] if len(where) > 5 else [])
    print(f"# Contract check vs `{a.base}`: {worst}\n")
    print("\n".join(lines) or "no contract file changed")
    names = ", ".join(os.path.basename(os.path.abspath(c)) for c in a.consumer) or "none given"
    print(f"\ncontract files: {len(contract)} matched, {len(changed)} changed; consumers searched: {names}")
    print(f"VERDICT: {worst}")
    return order.index(worst)

def selftest():
    import tempfile
    proto = ("service Orders {{ rpc GetOrder (OrderQuery) returns (Order); {extra} }}\n"
             "message OrderQuery {{ string id = 1; }}\nmessage Order {{ {fields} }}\nmessage Audit {{ string actor = 1; }}\n")
    base = {
        "proto/orders.proto": proto.format(extra="rpc PurgeOrders (OrderQuery) returns (Audit);", fields="string id = 1; Money total = 2;") + "message Money { int64 cents = 1; }\n",
        "src/orders.controller.ts": "@Controller({ path: 'orders', version: '2' })\nexport class OrdersController {\n  @Get(':id/invoice')\n  invoice() {}\n  @Post()\n  create() {}\n}\n",
        "src/orders.types.ts": "export interface CreateOrderRequest {\n  sku: string;\n  note?: string;\n}\nexport function formatTotal() {}\n",
        "schema/order-placed.json": '{"properties": {"orderId": {}, "placedAt": {}}, "required": ["orderId"]}\n',
        "openapi.yaml": "paths:\n  /orders/{id}/refund:\n    post:\n      summary: x\n",
    }
    consumer = {"lib/client.rb": "stub.get_order(query)\n", "src/api.ts": "http.get(`/v2/orders/${id}/invoice`)\nimport { formatTotal } from 'orders'\nconst body: CreateOrderRequest = {}\n",
                "src/events.ts": "on('order-placed', (e) => e.placedAt)\nhttp.post('/orders/' + id + '/refund')\n", "node_modules/x/index.js": "purge_orders()\n"}
    edit = lambda path, a, b: (path, base[path].replace(a, b))
    cases = [
        ("nothing changed", None, 0, "0 changed"),
        ("field added", edit("proto/orders.proto", "Money total = 2;", "Money total = 2; string note = 3;"), 0, "`Order.note` = 3 added"),
        ("field renumbered", edit("proto/orders.proto", "Money total = 2;", "Money total = 5;"), 2, "number 2 is now 5"),
        ("nested type retyped", edit("proto/orders.proto", "int64 cents", "string cents"), 2, "web/lib/client.rb:1"),
        ("field renamed", edit("proto/orders.proto", "string id = 1; Money", "string order_id = 1; Money"), 2, "renamed to `order_id`"),
        ("used rpc removed", edit("proto/orders.proto", "rpc GetOrder (OrderQuery) returns (Order);", ""), 2, "rpc `GetOrder` removed"),
        ("unused rpc removed", edit("proto/orders.proto", "rpc PurgeOrders (OrderQuery) returns (Audit);", ""), 1, "no use found"),
        ("required field added", edit("proto/orders.proto", "Money total = 2;", "Money total = 2; required string tax = 4;"), 2, "added as required"),
        ("route version bumped", edit("src/orders.controller.ts", "version: '2'", "version: '3'"), 2, "route `GET /v2/orders/:id/invoice` removed or changed"),
        ("route added", edit("src/orders.controller.ts", "  @Post()", "  @Get('recent')\n  recent() {}\n  @Post()"), 0, "route `GET /v2/orders/recent` added"),
        ("required request field", edit("src/orders.types.ts", "sku: string;", "sku: string;\n  quantity: number;"), 2, "as a required request field"),
        ("optional request field", edit("src/orders.types.ts", "sku: string;", "sku: string;\n  quantity?: number;"), 0, "field `CreateOrderRequest.quantity` added"),
        ("export removed", edit("src/orders.types.ts", "export function formatTotal() {}\n", ""), 2, "exported `formatTotal` removed"),
        ("payload key removed", edit("schema/order-placed.json", ', "placedAt": {}', ""), 2, "key `properties.placedAt` removed"),
        ("payload key now required", edit("schema/order-placed.json", '["orderId"]', '["orderId", "placedAt"]'), 2, "is now required"),
        ("openapi method changed", edit("openapi.yaml", "post:", "put:"), 2, "route `POST /orders/{id}/refund` removed or changed"),
    ]
    with tempfile.TemporaryDirectory() as tmp:
        api, web = os.path.join(tmp, "api"), os.path.join(tmp, "web")
        def write(root, files):
            for path, text in files.items():
                os.makedirs(os.path.dirname(os.path.join(root, path)), exist_ok=True)
                open(os.path.join(root, path), "w").write(text)
        write(api, base); write(web, consumer)
        run = lambda *c: subprocess.run(c, cwd=api, capture_output=True, text=True)
        run("git", "init", "-q", "-b", "main"); run("git", "add", "-A")
        run("git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base")
        check = lambda *extra: run(sys.executable, os.path.abspath(__file__), "main", *extra)
        globs = ["--contract", "proto/**/*.proto", "--contract", "src/*.controller.ts", "--contract", "src/orders.types.ts", "--contract", "schema", "--contract", "openapi.yaml"]
        for name, change, want, text in cases:
            write(api, base)
            change and write(api, dict([change]))
            got = check(*globs, "--consumer", web)
            assert got.returncode == want and text in got.stdout, (name, want, got.returncode, got.stdout, got.stderr)
        write(api, dict([cases[5][1]]))
        assert check(*globs).returncode == 1, "a break with no consumer given is a WARN, never OK"
        write(api, base)
        for name, extra in (("missing consumer", [*globs, "--consumer", os.path.join(tmp, "gone")]), ("glob matches nothing", ["--contract", "grpc/**/*.proto"]), ("no contract", [])):
            got = check(*extra)
            assert got.returncode == 3 and got.stderr and "VERDICT" not in got.stdout, (name, got.returncode, got.stdout)
        os.rename(os.path.join(api, "proto"), os.path.join(api, "moved"))
        got = check(*globs, "--consumer", web)
        assert got.returncode == 2 and "rpc `GetOrder` removed" in got.stdout, ("moved protos must not pass", got.returncode, got.stdout)
    print(f"contract-check selftest ok ({len(cases) + 5} cases)")

if __name__ == "__main__":
    selftest() if sys.argv[1:] == ["--selftest"] else sys.exit(main(sys.argv[1:]))
