---
id: 0025
title: An investigator researches every open decision, and the loop may take its recommendation only when told to
issues: []
status: accepted
date: 2026-12-17
supersedes: []
superseded_by: []
related: [HR-0009, HR-0017, HR-0021]
areas: [tooling]
---

# HR-0025: An investigator researches every open decision, and the loop may take its recommendation only when told to

> `meadow` (investigator) is a read-only agent that takes one open decision and returns the real
> options with pros, cons, risk and effort, a recommendation, the case against it, whether it can
> be undone, and a link per claim. `/plan` and `/handle` send her the decisions that turn on
> facts outside the repo; the user still decides. In the ticket loop a question is researched
> before its ticket parks, so the `Parked` comment carries the comparison. Only with
> `/autopilot --decide` does the loop act on her recommendation, and only when it is reversible,
> high-confidence, inside the ticket's scope and not on the list of things a person decides.

## Context

- No agent researched a decision. `harris` and `paulie` have web tools, but one settles a
  hypothesis about a running system and the other tries to refute a claim.
- `christopher` parks on any needed decision and cannot start an agent. `artie` settles a gap
  only from the code, decision records and siblings, and calls everything else a product
  question. So a technical question with a findable answer parked the ticket with a bare
  question, and two parks in a row stop a workspace run.
- In `/plan` and `/handle` the lead did online research in its own context.
- A plugin's agents ignore `permissionMode`, and a subagent cannot ask the user a question, so
  "may decide" cannot be a property of the agent
  ([subagents docs](https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope)).
- Research agents need a brief with an objective, an output format, sources and boundaries;
  effort scales with the question (a simple fact is one agent and three to ten tool calls); and
  without a source order they pick search-optimised pages over primary sources
  ([Anthropic, multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system)).
- Reversible decisions "can and should be made quickly by high judgment individuals or small
  groups"; irreversible ones slowly
  ([Amazon 2015 letter to shareholders](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm)).

## Decision

- **One agent, `meadow`, role Investigator.** Read-only tools with web access, pinned to the
  top-tier model (`opus`) with 30 turns: she weighs options, and HR-0021 keeps judging off the
  mid-tier model. One question per call.
- **A fixed text block comes back:** question, context, options table, `Recommendation`,
  `Against it`, `Reversible`, `Confidence`, `Needs a person`, `Not checked`, `Sources`. It fills
  the block in `shared/references/decisions.md`, and its sections match a decision record's
  ([MADR](https://adr.github.io/madr/)), so `decide` can write one from it.
- **Source order:** the repo and its accepted decision records, then official docs for the
  pinned version, the standard, the library's source and changelog; blogs last and marked.
- **She always researches, and never decides.** `shared/references/deciding.md` holds the
  brief, what is not researched (taste, access, a red gate), what is researched but only a
  person decides (product behaviour, a decision record, a backfill or migration, a public
  contract, a security surface, new spend or licence), and the rule.
- **In a session** the user decides, from her block. `/refine <id>` run by a person does this
  for a parked ticket: it researches the park's questions, asks, and un-parks with the answers.
- **In the loop, without a flag,** the ticket parks and the `Parked` comment carries her
  comparison for each question; a person replies with the option.
- **In the loop, with `--decide`,** the orchestrator takes her recommendation when the block
  says `Needs a person: no`, `Reversible: yes` and `Confidence: high`, is complete, and stays in
  the ticket's Scope. It writes a `Decided by the ticket loop` comment, re-dispatches the
  implementer (or the refiner) once with the decision, and lists every decision in the report
  and the PR's Overview. At most three researched questions and one decide round per ticket.

## Consequences

- **Gains:** a park can be answered in one line; fewer parks stop a run; the lead's context
  stays free of search results; every recommendation the user sees has its sources.
- **Costs:** one top-tier run per researched question, also in runs without `--decide`. A
  `Parked` comment is longer than five lines. A re-dispatched implementer starts with a fresh
  context, though the worktree is kept.
- **Accepted risks:** `Reversible` and `Confidence` are her own reading, and the orchestrator
  may agree too easily; the limits, the never-list and the PR Overview are the checks. With
  `--auto-merge --decide` in workspace mode a decision can merge before a person reads it; the
  `Decided` comment and the PR body are then the record, and the change is reversible by rule.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Give `harris` the job | He settles one hypothesis about a live system from the error tracker and logs, on the mid-tier model; weighing options is a different brief and needs the stronger one |
| Let `christopher` research and decide | The author of the diff would grade his own choice, and his context is the most expensive to fill with search results |
| The loop decides by default | A run nobody watches should not gain authority without being told to |
| Research only when `--decide` is given | A park without the comparison is the bare question it was before; the research is useful to the person either way |
| A `ticket-loop.json` key instead of a flag | Authority is a choice for one run, not a property of the project |
| `paulie` on every loop decision | Doubles the cost of each one; the rule already limits the loop to reversible, high-confidence choices, and `/plan` still sends risky decisions to him |
| A separate skill for researching parked tickets | `refine` already owns un-parking and the tracker writes; a second skill would repeat both and compete with it for the same request |
| A JSON return | The user reads the block in a session and in the tracker comment (HR-0021 chose text for the same reason) |

## Implementation

- `agents/meadow.md`, `shared/references/deciding.md`, `shared/references/decisions.md`
- `skills/autopilot`, `skills/refine`, `skills/plan`, `skills/handle`
- `agents/christopher.md` (`decisions`), `agents/artie.md` (`answers`, a person's reply)
- `project/ticket-format.md` (the `Decided` marker, the comparison in `Parked`)
- `tools/lint/structure.mjs` (`Investigator`), `README.md`, `docs/assets/crew/meadow.svg`

## Revisit when

- Decisions made with `--decide` are often reverted in review: tighten the rule, or send each
  to `paulie` first.
- Most researched parks are answered "as recommended": consider making `--decide` the default
  for epic mode, where one PR shows every decision.
- Her returns often end in `Incomplete: ran out of turns`: raise the limit or narrow the briefs.
- The cost of research in runs without `--decide` outweighs the answers it saves.
