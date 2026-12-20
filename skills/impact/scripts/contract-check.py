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
import argparse
import os
import re
import subprocess
import sys

sys.dont_write_bytecode = True  # no __pycache__ in the installed skill folder
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves the script's own folder off the path
from contract_parsers import diff_file
from proto_diff import diff_proto, parse_proto

SKIP_DIRS = {".git", "node_modules", "vendor", "dist", "build", "target", ".venv", "coverage", ".next"}
SKIP_FILES = (".lock", ".min.js", ".map", ".pb.go")

def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).stdout

def glob_re(glob):
    glob = glob.rstrip("/") + ("/**" if not re.search(r"[*?]", glob) and "." not in os.path.basename(glob.rstrip("/")) else "")
    out = re.escape(glob).replace(r"\*\*/", "(.*/)?").replace(r"\*\*", ".*").replace(r"\*", "[^/]*").replace(r"\?", "[^/]")
    return re.compile(out + "$")

def consumer_files(root):  # tracked files of a git checkout (no installed packages or ignored files), else a walk
    listed = subprocess.run(["git", "-C", root, "ls-files", "-z"], capture_output=True, text=True)
    walk = (os.path.relpath(os.path.join(d, n), root) for d, _, files in os.walk(root) for n in files)
    names = listed.stdout.split("\0") if listed.returncode == 0 else walk
    return [os.path.join(root, f) for f in names if f and not SKIP_DIRS & set(f.split(os.sep))]

def uses(consumers, needles):
    """{needle: ["repo/path:line", ...]} over every consumer checkout, one pass per file."""
    hits = {}
    ordered = sorted(needles, key=len, reverse=True)
    pattern = re.compile("|".join(re.escape(n) if "/" in n else rf"(?<![\w]){re.escape(n)}(?![\w])" for n in ordered))
    for root in consumers if needles else ():
        for full in consumer_files(root):
            name = os.path.basename(full)
            if name.endswith(SKIP_FILES) or name.startswith(".env") or not os.path.isfile(full) or os.path.getsize(full) > 1_000_000:
                continue
            with open(full, errors="ignore") as handle:
                for number, line in enumerate(handle, 1):
                    for match in pattern.findall(line):
                        hits.setdefault(match, []).append(f"{os.path.basename(os.path.abspath(root))}/{os.path.relpath(full, root)}:{number}")
    return hits

def stop(message):
    print(f"contract-check: {message}", file=sys.stderr)
    sys.exit(3)

def read(path):
    if not os.path.isfile(path):
        return ""
    with open(path, errors="ignore") as handle:
        return handle.read()

def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("base")
    ap.add_argument("--contract", action="append", default=[])
    ap.add_argument("--consumer", action="append", default=[])
    a = ap.parse_args(argv)
    if not git("rev-parse", "--verify", "-q", f"{a.base}^{{commit}}").strip():
        stop(f"unknown base ref: {a.base}")
    if not a.contract:
        stop("no --contract given: name the contract files from the Consumers fact")
    for consumer in a.consumer:
        if not os.path.isdir(consumer):
            stop(f"consumer dir not found: {consumer} (not checked is not OK; clone it or fix the Consumers fact)")
    before = [f for f in git("ls-tree", "-r", "--name-only", a.base).splitlines() if f]
    after = [f for f in git("ls-files", "-co", "--exclude-standard").splitlines() if os.path.isfile(f)]
    contract = set()
    for glob in a.contract:
        matched = {f for f in before + after if glob_re(glob).match(f)}
        if not matched:
            stop(f"contract path matches no file at {a.base} or now: {glob} (moved? fix the Consumers fact)")
        contract |= matched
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
        "proto/billing.proto": "package billing;\nmessage Order { string invoice = 1; }\n",
    }
    consumer = {"lib/client.rb": "stub.get_order(query)\n", "src/api.ts": "http.get(`/v2/orders/${id}/invoice`)\nimport { formatTotal } from 'orders'\nconst body: CreateOrderRequest = {}\n",
                "src/events.ts": "on('order-placed', (e) => e.placedAt)\nhttp.post('/orders/' + id + '/refund')\n", "node_modules/x/index.js": "purge_orders()\n"}
    def edit(path, old, new):
        return path, base[path].replace(old, new)
    cases = [
        ("nothing changed", None, 0, "0 changed"),
        ("field added", edit("proto/orders.proto", "Money total = 2;", "Money total = 2; string note = 3;"), 0, "`Order.note` = 3 added"),
        ("field renumbered", edit("proto/orders.proto", "Money total = 2;", "Money total = 5;"), 2, "number 2 is now 5"),
        ("nested type retyped", edit("proto/orders.proto", "int64 cents", "string cents"), 2, "web/lib/client.rb:1"),
        ("same name in another package", edit("proto/billing.proto", "invoice = 1", "invoice = 2"), 2, "`Order.invoice` = 1: number 1 is now 2"),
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
                with open(os.path.join(root, path), "w") as handle:
                    handle.write(text)
        write(api, base)
        write(web, consumer)
        def run(*command):
            return subprocess.run(command, cwd=api, capture_output=True, text=True)
        run("git", "init", "-q", "-b", "main")
        run("git", "add", "-A")
        run("git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base")
        def check(*extra):
            return run(sys.executable, os.path.abspath(__file__), "main", *extra)
        globs = ["--contract", "proto/**/*.proto", "--contract", "src/*.controller.ts", "--contract", "src/orders.types.ts", "--contract", "schema", "--contract", "openapi.yaml"]
        for name, change, want, text in cases:
            write(api, base)
            if change:
                write(api, dict([change]))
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
