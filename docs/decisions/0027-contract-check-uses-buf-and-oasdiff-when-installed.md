---
id: 0027
title: contract-check uses buf and oasdiff when they are installed, and its own parser otherwise
issues: []
status: proposed
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0014, HR-0023]
areas: [tooling]
---

# HR-0027: contract-check uses buf and oasdiff when they are installed, and its own parser otherwise

> For `.proto` files, `contract-check.py` runs `buf breaking` against the merge base when `buf` is
> on PATH; for OpenAPI files, `oasdiff breaking` when `oasdiff` is. Their findings feed the same
> consumer search and BLOCK/WARN/OK verdict, through a fixed mapping. Without the tool, or when it
> fails to compile or parse, the built-in parser runs and the report says which engine checked each
> file type. capo never installs either tool, and a tool that did not run is never read as OK.

## Context

- HR-0023 accepted "both scripts match text" as a risk. What the built-in parser reads today:
  - Protos (`proto_diff.py`): messages, enums, services, fields with their type (so singular to
    `repeated` shows), rpcs, all keyed by package. It skips `reserved` (`proto_diff.py:45`) and
    does not see `json_name` changes, a field moving into or out of a `oneof`, or a field number
    reused under a new name.
  - OpenAPI (`contract-check.py:150-158`): removed routes and methods, removed keys elsewhere
    (schema properties), and names newly added to a `required` list. It does not see a changed
    type or format, a removed enum value, a parameter that became required, or a changed response.
- `buf breaking` compiles both sides and, with no `buf.yaml`, applies the FILE rule set
  ([buf breaking usage](https://buf.build/docs/breaking/usage/#defaults-and-configuration)), with
  `--error-format=json` ([JSON output](https://buf.build/docs/breaking/usage/#format-output-as-json)).
  `--against '.git#ref=<ref>,subdir=<dir>'` takes any ref `git checkout` accepts
  ([inputs reference](https://buf.build/docs/reference/inputs/)); buf clones the local repo, so a
  remote ref name may be missing there, while a commit SHA is not. buf fails when an import outside
  its bundled well-known types cannot be resolved, and it downloads the deps a `buf.yaml` declares
  into its cache when a command needs them
  ([dependency management](https://buf.build/docs/bsr/module/dependency-management/#module-cache)).
- `oasdiff breaking <ref>:<path> <path>` reads the base from git and grades findings ERR or WARN;
  its exit code is non-zero only with `--fail-on`
  ([oasdiff breaking changes](https://github.com/oasdiff/oasdiff/blob/main/docs/BREAKING-CHANGES.md)).
- HR-0014 set the pattern for sec-scan: run what is installed, name what was skipped, add no tool
  to a project.
- Neither tool was installed on the machine this was written on. Before acceptance, one diff the
  built-in parser passes as OK (a `reserved` removal, a field moved into a `oneof`) is run through
  buf, and the result goes here.

## Decision

- **Engine per file type.** `.proto`: `buf` when installed. OpenAPI (`openapi.*`, `swagger.*`, or a
  file with a top-level `openapi:` or `swagger:` key): `oasdiff` when installed. Everything else
  stays on the built-in parser.
- **Proto roots.** A root is the folder of the nearest `buf.yaml` above a changed `.proto`, else the
  deepest folder that holds every changed `.proto` under the same `--contract` glob. A wrong guess
  shows as an unresolved import and falls back.
- **Base.** The merge base of HEAD and the base branch, as a SHA: `.git#ref=<sha>,subdir=<root>` for
  buf, `<sha>:<path>` for oasdiff.
- **Config.** A project's `buf.yaml` wins when present; FILE applies otherwise. oasdiff runs with
  its defaults.
- **Scope.** Findings outside the files the `--contract` globs matched are dropped.
- **Verdict mapping.** Each tool finding becomes a finding line with path, line when the tool gives
  one, and change; its needles are the type, field, rpc or route names it carries.

  | Tool finding | Consumer use found | Verdict |
  | ------------ | ------------------ | ------- |
  | buf finding, oasdiff ERR | yes | BLOCK |
  | buf finding, oasdiff ERR | no | WARN |
  | oasdiff WARN | yes | WARN |
  | oasdiff WARN | no | listed, OK |

  Exit codes are unchanged. Under a tool engine, additive lines (`route added`) are not reported.
- **Fallback is loud.** A missing tool, a compile error, an unresolved import or unparseable output
  falls back to the built-in parser for that file type and adds `engine: built-in (<reason>)` to the
  report. A tool that ran and found nothing is OK.
- **No installs.** capo never installs either tool or runs `buf dep update`. buf may still fetch the
  deps a project's own `buf.yaml` declares.
- **Tests.** The selftest keeps covering the built-in path; PATH stubs that print recorded tool
  output cover the adapters, the mapping and the fallback, as `sec-scan.test.mjs` does.

## Consequences

- **Gains:** where the tools are installed, proto and OpenAPI breaks are judged by tools built for
  it, including the misses listed above.
- **Costs:** the same diff can get BLOCK on a machine with buf and WARN on one without; the engine
  line makes the difference visible. The adapters live in a module of their own to keep
  `contract-check.py` under the 400-line cap. Needles come from tool messages whose wording is not a
  stable contract. buf can make a network call for a project's declared deps.
- **Accepted risks:** a tool's output changes shape; the adapter treats what it cannot parse as a
  fallback, not as OK, and the report says so.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the built-in parser only | The misses above stay, and HR-0023's accepted risk stays as large |
| Require buf and oasdiff | Projects that lack them would lose the check instead of getting the built-in one, and every project would need owners to approve two new tools |
| Also wire griffe (Python) and api-extractor (TypeScript) | griffe needs package names the Consumers fact does not carry; api-extractor needs a build and a config per package |

## Implementation

- `skills/impact/scripts/contract-check.py`, a new `skills/impact/scripts/contract_engines.py`
- `skills/impact/SKILL.md` (the engine line in the report), a PATH-stub test beside the script

## Revisit when

- A team reports that machine-dependent verdicts cost more than the misses; then CI becomes the one
  place the verdict counts.
- buf or oasdiff change their output format.
- buf gains an offline flag, so declared deps can be read from the cache only.
