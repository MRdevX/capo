---
id: 0034
title: A ticket's lesson goes into a test or a project rule, debugging starts from a repeatable check, and a self review loads only its own steps
issues: []
status: accepted
date: 2026-12-23
supersedes: []
superseded_by: []
related: [HR-0011, HR-0021, HR-0030]
areas: [tooling]
---

# HR-0034: A ticket's lesson goes into a test or a project rule, debugging starts from a repeatable check, and a self review loads only its own steps

> When a ticket shows that a belief about the project was wrong, `build` or `debug` proposes the
> cheapest form that stops a repeat: a test or lint rule, else a path-scoped rule, else a decision
> record. There is no library of lessons. `debug` first finds one repeatable check that shows the
> problem and looks for prior work. `review` keeps the steps for a teammate's PR in a reference.
> No skill or agent is added.

## Context

- capo was compared with the compound-engineering plugin, which has 39 skills, to see what it does
  better at the ticket-to-PR job.
- `retro` improves capo monthly, `calibrate` learns from posted reviews and `decide` holds choices.
  Nothing kept what a ticket taught about the project's own code.
- `debug` handed a problem that needed a reproduction to "a local debugging session", which no
  skill provides, and never looked for a PR that already fixes it.
- `review/SKILL.md` was 23.1 KB. 10.4 KB of it is only for a teammate's PR, yet every self review
  from `handle`, `build`, `pr` and `christopher` loaded it.
- `pr-responding.md` said how to answer a reviewer, not how to tell whether the reviewer is right.

## Decision

- **Lessons** follow `shared/references/lessons.md`: at most one per ticket, only for a corrected
  belief someone would likely repeat, and written only after the user says yes.
- **`debug`** starts from a check that fails on the exact symptom, searches open and merged PRs,
  and questions shared assumptions after three refuted hypotheses.
- **`build` and `tdd`**: after two failed fixes the shared assumption is checked, and a new test has
  to fail for the right reason.
- **Review comments** are judged against the code before they are fixed or answered.
- **`review`** holds steps 1 to 5. Steps 6 to 8 are in `references/teammate-pr.md`, same wording and
  same numbers.

## Consequences

- **Gains:** a self review loads about 10 KB less. Lessons land where `silvio` and the gate already
  look, so nothing new has to be searched or kept fresh.
- **Costs:** `debug` takes longer before its first hypothesis. A teammate review opens one more file.
- **Accepted risks:** `autopilot` does not propose lessons, since nobody is there to say yes. The
  review split was not scored with the golden replay, because no reference set exists on the
  machine it was made on; the moved text was compared with the old text instead.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A `docs/solutions/` library with its own skill, as compound-engineering has | It needs a schema, a search step in every plan and a refresh job; a note that has to be looked up does not stop a repeat |
| Write the lesson without asking | A project rule loads in every later session that touches those files, so the user decides |
| Skills for reproducing, handing off or watching a PR | One section in `debug`, the plan's Status block and the desktop app cover them |
| A lighter review for tiny diffs | It could miss findings, and there is no reference set here to measure that |

## Implementation

- `shared/references/lessons.md`, `shared/references/pr-responding.md`
- `skills/debug/SKILL.md`, `skills/build/SKILL.md`, `skills/tdd/SKILL.md`, `skills/handle/SKILL.md`
- `skills/review/SKILL.md`, `skills/review/references/teammate-pr.md`

## Revisit when

- Most proposed lessons are declined, or the rules files grow past what a session should load.
- A golden replay shows a teammate review misses points it found before the split.
