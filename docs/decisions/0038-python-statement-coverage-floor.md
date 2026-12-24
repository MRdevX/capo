---
id: 0038
title: Hold Python to a statement-coverage floor that only rises, up to 95
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0014, HR-0034, HR-0037]
areas: [tooling]
---

# HR-0038: Hold Python to a statement-coverage floor that only rises, up to 95

> Python gets its own statement floor, separate from the JavaScript line floors in HR-0037.
> The floor is a committed whole percent that only rises and stops at 95. It is set to
> `min(95, floor(measured statements))` from a traced remeasurement. Branches are reported
> and never fail the check. Shell stays out. The committed floor must be one the CI collector
> can meet: statement counts move with the coverage.py version, so a floor taken from a
> different collector can fail CI even when the tests did not change.

## Context

- HR-0037 left a Python statement floor for a later record, after a traced measurement was
  stable in this repo's CI. `tools/coverage/python.mjs` now traces the three `--selftest`
  entries, including children that `contract-check.py` spawns, and `npm run check` prints
  the numbers.
- Last CI reading on Ubuntu with apt `python3-coverage` 7.13.5, `gitleaks` absent:
  statements **92.88% (639/688)**, branches **86.71% (300/346)**. The same CI job on `main`
  after the loop-coverage raise still printed those counts.
- A remeasurement on this checkout with the current checker, Python 3.12.3 and apt
  `python3-coverage` **7.4.4**, `gitleaks` absent: statements **92.91% (642/691)**, branches
  **86.49% (333/385)**. The statement and branch counts moved with the collector version.
  Both readings floor to 92. The starting floor is the lower of those two whole percents, so
  CI can pass.
- Combined Python statements in the CI reading are 688. One uncovered statement is about
  0.15 points. A floor of 93 would sit above the 92.88% CI reading and fail the check.
- The JavaScript floors stay at 95. They do not judge Python. Shell still has no collected
  line coverage.

## Decision

- **Python has its own statement floor.** Combined traced statement coverage of the
  production `.py` files is judged against a committed whole-percent floor in
  `tools/coverage/floors.json`. A rise in a JavaScript area does not excuse a drop in
  Python, and a rise in Python does not excuse a drop in a JavaScript area.
- **The floor only goes up, and stops at 95.** A floor is `min(95, floor(measured
  statements))`. A committed Python floor lower than the same floor on the merge base with
  `main` fails. Raising is manual: the check prints the raise command when the measured
  statements allow a higher whole percent, and it still passes.
- **Remeasurement.** The floor that lands is taken from the checker's traced remeasurement.
  The remeasurement names the collector version and whether `gitleaks` was present.
- **The committed floor must be one the CI collector can meet.** CI installs
  `python3-coverage` from apt on the runner image. A local collector can report a different
  statement count and a different percent. If the local whole percent and the last CI whole
  percent differ, the starting floor is the lower of the two, so the CI collector can meet
  it.
- **What the gate fails on.** `npm run check` fails when Python statements fall below the
  committed floor, or when the Python floor is lowered versus the merge base with `main`.
  It also still fails on the JavaScript rules in HR-0037. A suite that ran and left no
  Python coverage result fails. Missing `python3-coverage` fails.
- **Branches reported only.** The check prints Python branch coverage and does not fail on
  it.
- **Shell stays out.** Shell has no collected line coverage, so it has no floor.
- **JavaScript floors stay as they are.** This record does not change the JavaScript areas,
  their floors, the new-file rule, or the loop-copy remap.

## Consequences

- **Gains:** a drop in Python statements fails on its own. A lowered Python floor cannot
  hide behind the current run. The collector version is named, so a later remeasurement can
  tell a real coverage drop from a collector change.
- **Costs:** one more floor to remeasure, raise and review. A collector upgrade in CI can
  move the measured percent without a test change.
- **Accepted risks:** if a later CI collector reports a lower whole percent than the
  committed floor, the check fails until the tests cover the gap or a new record changes
  the floor. Everyday work can leave the Python floor one point below what the statements
  would allow, because the gate does not force the raise.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep printing Python numbers with no floor | The measurement path is in CI and the last two CI readings agreed at 92.88%. Leaving the floor unset after that reading would let Python statements fall without failing the check |
| Set the floor from the local 92.91% reading alone | The local collector is 7.4.4. CI runs 7.13.5 and reported 92.88%. A floor the CI collector cannot meet would fail every pull request |
| Floor Python branches as well | CI branches are 86.71%. A branch floor would fail the current suite. HR-0037 already reports JavaScript branches without failing on them |
| Fold Python into a combined floor with JavaScript | Python uses a different collector and a statement metric. A combined number would let one language hide a drop in the other |
| A shell floor now | No shell line coverage was collected. A shell floor would be a guess. shellcheck is not coverage |

## Implementation

- `tools/coverage/floors.json` holds the Python statement floor beside the JavaScript floors
- `tools/coverage/floors.mjs`, `tools/coverage/python.mjs` and `tools/coverage/check.mjs`
  judge that floor and refuse a lowered value
- `npm run check` fails below the Python floor
- HR-0037 stays as written. This record is the later Python decision it pointed to

## Revisit when

- The Python statement floor reaches 95: decide whether the rising floor can become a flat
  95% check.
- A CI collector upgrade moves the measured statement percent across a whole-percent
  boundary.
- A collector can measure shell lines: decide whether shell gets a floor.
