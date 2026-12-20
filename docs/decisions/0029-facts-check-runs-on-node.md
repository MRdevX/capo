---
id: 0029
title: Run facts-check on Node, split into one module per check
issues: []
status: accepted
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0023, HR-0015]
areas: [tooling]
---

# HR-0029: Run facts-check on Node, split into one module per check

> `shared/scripts/facts-check.sh` becomes `shared/scripts/facts-check.mjs`, with the fact lookups
> in `shared/scripts/lib/facts.mjs` and one module per check in `shared/scripts/facts-checks/`.
> Its command line, report and exit codes stay the same, so the `facts-check` and `onboard`
> skills only change the file they link. The other shell scripts stay in bash.

## Context

- `facts-check.sh` is 344 lines: four checks (paths, rule globs, commands, service map), three
  embedded awk programs, and the glob matching in bash. It is the largest script in `shared/` and
  the only one whose checks cannot be tested one by one.
- Its test, `facts-check.test.mjs`, already runs it from Node and compares output.
- The rest of the tooling (CLI, lint, ticket loop) is Node, and every machine and project that runs
  the skills already has Node for the loop and the CLI.

## Decision

- **Entry point.** `node <shared>/scripts/facts-check.mjs`, same arguments, same report lines,
  exit 0 clean, 1 drift, 2 usage.
- **Layout.** `lib/facts.mjs` holds `factFiles`, `factRows`, `serviceMapPath` and the backtick
  reader, the Node twins of `lib/facts.sh`. `facts-checks/{paths,globs,commands,map}.mjs` each
  export one check. No file over 150 lines.
- **Proof.** Before the bash version is deleted, both versions run on this repo and on one other
  project and their output is diffed.

## Consequences

- **Gains:** each check is a function with its own tests; no awk to review; one glob matcher.
- **Costs:** `lib/facts.sh` and `lib/facts.mjs` both read the facts, so a change to the fact
  format touches both. The structure lint and the tests of each pin that they agree on bold rows.
- **Accepted risks:** a project that called `facts-check.sh` from its own scripts breaks on the
  next sync; no such caller is known, and the skills are the documented way to run it.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep it in bash and split it into sourced files | The awk programs stay, and sourced bash files are still hard to test one at a time |
| Port every shell script to Node | Most are short wrappers around git, gh and jq, where bash is the clearer language |

## Implementation

- `shared/scripts/facts-check.mjs`, `shared/scripts/lib/facts.mjs`, `shared/scripts/facts-checks/`
- `shared/scripts/facts-check.test.mjs`; delete `shared/scripts/facts-check.sh`
- `skills/facts-check/SKILL.md`, `skills/onboard/SKILL.md`

## Revisit when

- A machine that runs the skills has no Node.
