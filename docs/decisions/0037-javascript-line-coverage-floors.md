---
id: 0037
title: Hold each JavaScript area to a line-coverage floor that only rises, up to 95
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0014, HR-0024, HR-0034]
areas: [tooling]
---

# HR-0037: Hold each JavaScript area to a line-coverage floor that only rises, up to 95

> JavaScript line coverage is judged per area against a committed whole-percent floor that only
> goes up and stops at 95. `tools/`, `shared/`, `project/loop/` and
> `project/templates/house-rules-wrapper.mjs` each have their own floor. A drop below that floor,
> a lowered floor, or a new in-scope file under 95% fails the gate. Branches are reported and
> never fail the check. Python is measured later and floored only by a later record. Shell stays
> out until a collector can measure it. The floors themselves land with the checker, from a
> remeasurement, not from this record.

## Context

- On `main` at `191c6bd`, production `.mjs` under `tools/`, `project/` and `shared/` counted 41
  files. Tests and fixtures were out. `user/` and `skills/` have no production `.mjs`.
- After ticket-loop copies were mapped back onto `project/loop/`, combined line coverage was
  87.71% (3227/3679), branches 82.96%, functions 91.58%. Reaching 95% of those 3,679 lines needs
  269 more covered lines. Those combined numbers describe the repo. They are not a floor.
- A naive run that credits only source paths reported 45.55% lines, because the loop tests
  execute copies under `/tmp`. Node's built-in reporter reported 90.83% lines, because the loop
  entry scripts were absent from the loaded-file set. Neither reading is a safe floor.
- Folder rollup after the remap: `tools/` 96.31% (756/785), `shared/` 97.07% (398/410),
  `project/loop/` 84.51% (2073/2453), and `project/templates/house-rules-wrapper.mjs` 0% (0/31).
  Leaving the wrapper out of the combined denominator gave 88.46% (3227/3648).
- `project/loop/` is 2453 of 3679 counted lines. A one-point drop in loop coverage is about 25
  lines, under 0.7 points of the combined score, so a combined floor of 87 can stay green while
  loop coverage falls. A rise in `tools/` or `shared/` can hide that drop.
- Python, with subprocess tracing, covered 90.61% of statements (642/691) and 86.49% of branches
  across five files. `npm test` today only asserts that each self-test exits 0. `python3 -I`
  ignores `PYTHONPATH`, so a coverage hook cannot ride along with the suite as it is written.
- Shell has 19 scripts and 1,144 lines. Node tests spawn nine of them. Eight scripts have no
  test file. No shell line coverage was collected. shellcheck is not coverage.
- Two secret-scan tests skip without `gitleaks` (HR-0014). A floor measured on one machine can
  move when that tool appears, so a remeasurement says which optional tools were present.
- `package.json` has no dependencies and no lockfile. CI calls the shared check workflow with
  `install: false` (HR-0024). Node's `--test-coverage-lines` scores only the files the runner
  loaded, and it knows nothing about the merge base.
- The least covered production files after the remap were the wrapper, then `linear-client.mjs`
  (58.82%), `linear.mjs` (59.09%), `github.mjs` (72.09%), `tracker.mjs` (72.15%), `rank.mjs`
  (79.83%), `agent-merge.mjs` (82.72%), and shorter gaps in `lib/gh.mjs`, `install.mjs`,
  `index.mjs`, `tracker-args.mjs`, `facts-checks/paths.mjs` and `agent-loop.mjs`.

## Decision

- **Line floors only go up.** Each JavaScript area is judged on line coverage against a
  committed whole-percent floor. The floor only rises. A committed floor lower than the same
  floor on the merge base with `main` fails.
- **Target 95.** The target is 95. A floor is `min(95, floor(measured lines))`. Raising stops
  at 95.
- **Separate JavaScript floors.** `tools/`, `shared/`, `project/loop/` and
  `project/templates/house-rules-wrapper.mjs` each have their own floor, judged on that area's
  own lines. A rise in one area does not excuse a drop in another.
- **Remeasurement.** Each floor that lands in the repo is taken from the checker's
  remeasurement when the gate is built, with the same loop-copy remap, and never from a second
  tool or from the combined 87.71% reading. The remeasurement names which optional tools were
  present. Until that gate exists, the rollup above is background only.
- **What the gate fails on.** The JavaScript check fails when any of these is true:
  - Line coverage of `tools/`, `shared/`, `project/loop/` or the wrapper is below that area's
    committed floor.
  - A committed floor is lower than the same floor on the merge base with `main`.
  - A new in-scope source file covers less than 95% of its lines.
  - An in-scope source file is missing from the report.
  - The suite ran and produced no coverage result.
- **New files and left-out paths.** A new source file covers 95% of its lines from its first
  pull request. A git rename that is at least half unchanged is not new. A file with no
  executable lines passes. In scope: production `.mjs` under `tools/`, `shared/`,
  `project/loop/` and `project/templates/house-rules-wrapper.mjs`. Out of the JavaScript
  denominator: `*.test.mjs`, `fixtures/`, and anything that is not production JavaScript. There
  is no generated JavaScript in that denominator. Ignore comments in source are unused. Own
  tests of that code count. Tests assert behaviour (HR-0034).
- **Loop-copy remap.** Ticket-loop tests copy `project/loop` into a temporary repo and run
  `.agents/loop/*.mjs`. Coverage tools credit the copy. The gate maps hits under that temporary
  tree back onto `project/loop/`, or the tests run the source files in place. Remapping keeps
  the current isolation of those tests. The loop floor is valid only after that attribution.
  The checker fails if an in-scope loop file is missing from the remapped report.
- **Branches reported only.** The check prints branch coverage and does not fail on it. It
  prints the raise command when an area can take a higher whole percent, and it still passes.
  Raising is manual: someone runs that command and commits the floor with the tests that
  earned it. The raise writes `min(95, floor(measured lines))` and never lowers the value.
- **The wrapper stays in scope.** `project/templates/house-rules-wrapper.mjs` is kept in
  scope, tested, and given its own floor. It is the only production `.mjs` under
  `project/templates/`. Naming the file keeps a 0% reading visible. The floor pull request
  adds a behaviour test that stubs `git`, then remeasures, and commits whatever that
  remeasure supports. A dedicated floor of 0 fails nothing until tests land.
- **Python measured later.** Python is called out separately. The first gate does not put a
  Python number in the check. After the JavaScript gate is green, Python gets a measurement
  path that traces subprocesses. A Python statement floor waits for a later record, from a
  fresh traced measurement in this repo's CI.
- **Shell stays out until it can be measured.** Shell has no collected line coverage, so it
  has no floor. JavaScript floors at 95% can still leave `shipped.sh`, `worktree.sh`,
  `ticket-context.sh`, and the retro and review scripts untested.
- **CI without a lockfile** if Node's built-in V8 coverage is enough. Prefer Node 22's
  coverage, a remap, and a checker written in this repo. That keeps `install: false` and
  needs no lockfile. Node's reporter is the wrong judge on its own; the checker merges
  remapped hits, applies each floor, and compares with `main`. If built-in coverage cannot
  remap the loop copies reliably, stop and write a dependency decision before adding a
  package. The coverage judgement belongs in the same CI job as `npm run check`, or in a step
  that job always runs. Checkout needs history back to `main`. Everyday `npm test` keeps
  running without a coverage threshold.
- **A suite that did not run** is listed as not checked. A suite that ran and left no result
  fails.
- **Revisit** when every JavaScript floor is 95: whether the floors file and the new-file
  rule can go, whether a flat 95% check can replace them, and whether Python and shell then
  get their own floors. Each of those is its own decision if the scope grows.

## Consequences

- **Gains:** a drop in `project/loop/` fails on its own lines. `tools/` and `shared/` cannot
  slip from the mid-90s toward a combined floor without failing. The wrapper's 0% stays
  visible. A lowered floor cannot hide behind the current run. CI stays without a lockfile
  while Node's coverage is enough.
- **Costs:** four JavaScript floors to remeasure, raise and review, instead of one. The
  checker has to remap loop copies. The floor pull request adds a wrapper test. Python and
  shell stay uncovered by the first gate, so a JavaScript floor of 95 does not mean those
  languages are tested.
- **Accepted risks:** optional tools such as `gitleaks` can move a measured percent between
  machines; the remeasurement names what was present, and `npm test` stays free of a
  threshold. Everyday work can leave a floor one point below what the lines would allow,
  because the gate does not force the raise. If the remap cannot be done with built-in
  coverage, the no-lockfile choice is reopened in a later record.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| One JavaScript floor, from the combined 87.71% rounded down to 87, then remeasured | It matches the single suite and single CI job, and it is simpler to wire. A one-point drop in `project/loop/` is under 0.7 points of the combined score, so the combined floor can stay green while loop coverage falls, and `tools/` and `shared/` can slip toward that combined floor without failing on their own |
| Leave `project/templates/house-rules-wrapper.mjs` out of scope | Faster floor, weaker scope. The file is 31 lines at 0%, and leaving it out hides that. Folding those lines into `project/loop/` would mix a copied template with the ticket loop and blunt the loop floor |
| A Python statement floor in the first gate, from the 90.61% reading rounded down to 90 | Python can be measured, but `npm test` does not emit Python coverage, `python3 -I` blocks the usual hook, and `contract-check.py --selftest` under-counts unless children are traced. Flooring Python now would add a second collector, a CI install, and a suite change before the JavaScript remap is proven |
| A shell floor now | No shell line coverage was collected. A shell floor would be a guess. shellcheck is not coverage |
| Node's `--test-coverage-lines` as the judge | It scores only the files the runner loaded, knows nothing about the merge base, and lets a lowered number or a new file pass |
| Add `c8` (or another coverage package) in the first gate | `package.json` has no lockfile, and CI runs with `install: false`. A package needs a lockfile and a CI install, or vendoring, unless built-in coverage cannot remap the loop copies |

## Implementation

This record lands first. The checker, the floors and the CI judgement land in the following
change. This pull request does not add them.

- Production `.mjs` under `tools/`, `shared/`, `project/loop/`, and
  `project/templates/house-rules-wrapper.mjs`
- A coverage checker and a committed floors file, added with the gate
- A behaviour test beside `project/templates/house-rules-wrapper.mjs`
- `.github/workflows/ci.yml` and `npm run check`, so a pull request cannot merge below a floor

## Revisit when

- Every JavaScript floor is 95: decide whether the floors file and the new-file rule can go,
  and whether a flat 95% check replaces them.
- The JavaScript gate is green and a traced Python measurement is stable in CI: decide a
  Python statement floor in a new record.
- A collector can measure shell lines: decide whether shell gets a floor.
- Built-in V8 coverage cannot remap the loop copies reliably: write a dependency decision
  before adding a package.
- An optional tool's presence moves a floor often enough that the remeasurement rule is not
  enough.
