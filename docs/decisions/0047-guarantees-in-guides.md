---
id: 0047
title: A project may keep guarantees in its guides, each with an id and the test that proves it
issues: []
status: accepted
date: 2026-12-26
supersedes: []
superseded_by: []
related: [HR-0022, HR-0034, HR-0046]
areas: [tooling]
---

# HR-0047: A project may keep guarantees in its guides, each with an id and the test that proves it

> Capo stays spec-first: the ticket is the spec for a change. A project that wants its specs to
> outlive the ticket sets the optional **Guarantees** fact. Its guides then carry a table of
> guarantees, each with a stable id and the test that proves it; a ticket says which guarantees
> it adds, changes or removes; and the table changes in the same pull request as the code. A
> script fails when a named test is gone. No new skill, no spec folder, nothing for a project
> that leaves the fact at `none`.

## Context

- Three levels are in use for spec-driven development: spec-first (written for the change, then
  set aside), spec-anchored (kept and updated) and spec-as-source
  ([Böckeler, 2025](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html#definition)).
  Capo's flow is spec-first: the ticket's Acceptance is the spec, the plan is per ticket and not
  committed (HR-0022), and `melfi` checks the diff against both.
- The house rules already say where current behaviour belongs ("Current behaviour is described
  in `docs/`, which is rewritten in place") and how tests are named ("after the guarantee"). No
  skill acts on the first.
- A project using capo measured the result: a guide that listed about a quarter of the
  operations its API contract had, and about a third of its recent feature pull requests
  changed no guide.
- Sources disagree on keeping specs. Spec Kit lists four models and says "None is the default"
  ([persisting specs](https://github.com/github/spec-kit/blob/main/docs/how-to/persisting-specs.md)).
  The failure reported for kept specs is that they go stale. The failure reported for heavy
  formats is review load: "I'd rather review code than all these markdown files"
  ([Böckeler](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html#reviewing-markdown-over-reviewing-code)).
- The same sources scale the spec to the change: none for a one-line fix, a short one by
  default, a full one for contracts, migrations and security
  ([OpenSpec, progressive rigor](https://github.com/Fission-AI/OpenSpec/blob/main/docs/concepts.md#keep-it-lightweight-progressive-rigor)).
- HR-0034 rejected a library of lessons because "a note that has to be looked up does not stop
  a repeat". A row that names a test is different in one way: the test fails when the behaviour
  changes, and the script fails when the test is gone.

## Decision

- **The fact.** Project facts get an optional row, **Guarantees**: the guides that carry
  guarantee tables (a folder or a glob), or `none`. Every rule below applies only when it is set.
- **The table.** Under a `## Guarantees` heading:

  | Id | Guarantee | Proof |
  | -- | --------- | ----- |
  | `AREA-1` | One observable behaviour, in one sentence | path of the test file that proves it |

  An id is the guide's area in capitals and a number. It is never reused and never renumbered;
  a guarantee that no longer holds is removed with its row. A row describes behaviour, not
  implementation.
- **The ticket.** `Scope` may carry one line: `Guarantees: adds <id>, changes <id>, removes <id>`,
  or `Guarantees: none`. It is not part of the definition of ready.
- **The change.** `build` and `pr` update the table in the same change as the code and the test.
- **The review.** `melfi` reports a `guarantee gap` when a ticket names an id the diff does not
  touch, when the diff changes behaviour a row describes and leaves the row or its test as they
  were, or when a row's proof does not assert it.
- **The check.** `shared/scripts/guarantees-check.mjs <path>…` exits non-zero when a proof file
  does not exist, an id appears twice, or a table lacks a column. A project adds it to its gate.
- **The size rule,** in the house rules:

  | Change | Spec |
  | ------ | ---- |
  | Styling, copy, dependencies, infrastructure | none beyond the pull request |
  | Behaviour fix | the guarantee it restores, and a test that failed before |
  | Feature | a ticket with Acceptance, and the guarantees it changes |
  | Epic or new domain | a decision record first, then tickets |

- **Not done:** no backfill. A guide gets guarantees when a ticket touches its feature.

## Consequences

- **Gains:** behaviour that matters is written once, next to the guide a person already reads,
  and tied to a test; a later ticket can name what it changes; the spec reviewer has something
  that outlives the ticket to check against.
- **Costs:** one more table to keep true in every pull request that changes behaviour; one more
  optional fact; `melfi` reads the guides as well as the ticket.
- **Accepted risks:** this ships before any project has run it for a full epic. It is opt-in, so
  the first project that sets the fact is the trial; if its tables go stale within a few epics,
  this record is reverted and only HR-0046 stays. A proof path can exist and still not assert its
  row; only the review catches that.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A `docs/specs/` tree with a delta per change, as OpenSpec has | A third place that describes the same behaviour, beside the guide and the ticket, and a merge step per change |
| Adopt Spec Kit, Kiro or OpenSpec files | Their requirement, design and task files repeat the ticket, the plan and the decision records |
| Gherkin feature files | A second test language and runner for projects that already name tests after guarantees |
| Criterion ids per ticket (`AC1`), carried into tests and reports | They end with the ticket; nothing outlives the merge |
| Make the `Guarantees:` line part of the definition of ready | Every open ticket in every project would go back to refinement |
| Wait for a trial in one project before shipping anything | The trial needs the fact, the review and the check to exist; shipping them opt-in is the trial |

## Implementation

- `house-rules.md` (the fact row, the size rule), `project/templates/AGENTS.md`, `tools/cli/install-map.mjs`
- `project/ticket-format.md`, `shared/references/ticket-creating.md`
- `agents/melfi.md`
- `shared/scripts/guarantees-check.mjs` and its test
- `skills/build/SKILL.md`, `skills/pr/SKILL.md`

## Revisit when

- A project that set the fact has tables whose rows no longer match the code.
- No project has set the fact three months after this ships: remove it.
- Plans need to be shared between people (HR-0022's trigger): then decide again where a spec lives.
