---
id: 0021
title: Evidence, spec and standards agents run on the mid-tier model, and every review agent returns a fixed block
issues: []
status: accepted
date: 2026-12-15
supersedes: []
superseded_by: []
related: [HR-0014, HR-0017]
areas: [tooling]
---

# HR-0021: Evidence, spec and standards agents run on the mid-tier model, and every review agent returns a fixed block

> `harris` (evidence), `melfi` (spec) and `silvio` (standards) are pinned to the mid-tier model
> with a turn limit. `paulie` (skeptic) and `furio` (security) stay on the session model, with a
> turn limit only. Every review agent returns a fixed block that starts with `Findings: <n>` or
> `Findings: none`, and the lead starts the reviewers that `shared/scripts/diff-facts.sh` names.

## Context

- Thirty days of use in one setup: the skeptic ran about 156 times, the standards agent about
  91, and `/review` about 113.
- The evidence, spec and standards agents had `model: inherit`, so each of those runs was billed
  at the session model, usually the most expensive one. None had `maxTurns`.
- The spec and standards agents returned free text. An empty answer could mean "no findings" or
  "ran out of turns", and the lead could not tell which.
- The standards agent also reported bugs and security problems, which the correctness pass and
  the security agent already own, so one defect came back two or three times and each copy went
  to the skeptic.
- Which reviewers to start was decided from prose in three skills, after reading the diff.
- At the `/debug` stop the skeptic got only the proposed cause and its evidence, which asks for
  a confirmation.

## Decision

- **Pinned to the mid-tier model (`sonnet`):** `harris` with 25 turns, `melfi` with 20, `silvio`
  with 25. They work from a brief and bounded sources: a row of the service map, a ticket and a
  plan, written rules.
- **On the session model (`inherit`):** `paulie` and `furio`, with 30 turns. A skeptic or a
  security reader weaker than the author of the claim agrees with it.
- **One return shape for review agents.** First line `Findings: <n>` or `Findings: none`. Each
  finding has the rule or requirement quoted with its source, `path:line`, what is wrong and the
  smallest fix. Last lines `Checked:` and `Not checked:`. Out of turns, the agent prints the
  block with what it has and ends with `Incomplete: ran out of turns`. A return without the
  first line, or with the last one, is reported as incomplete, never as clean.
- **`silvio` is standards only:** house rules, decision records, documented project standards,
  naming and structure smells. A bug or security problem seen in passing is one
  `Outside my scope:` line that names the owner.
- **Reviewers come from `diff-facts.sh <base> [head]`.** It reads file names and line counts,
  never contents, and prints `files`, `lines`, `packages`, `tests_only`, `docs_only`,
  `migrations`, `security_surface`, `contracts`, `infra` and a last `reviewers:` line.
  `/review`, `/build` and `/handle` start that set. The security trigger table still decides
  when a surface is one no file name shows.
- **The skeptic sees the alternatives.** At the `/debug` stop it gets the full symptom list and
  the ruled-out hypotheses, and names the strongest alternative cause before its verdict.

## Consequences

- **Gains:** the three most frequent agent runs after the skeptic cost less; a run cannot go on
  without end; "no findings" is a line the lead can read; one defect is found once; a docs-only
  diff starts no agents.
- **Costs:** a mid-tier model may miss a subtle rule conflict or a criterion met by code far from
  the diff. The file-name patterns in `diff-facts.sh` need care as stacks change.
- **Accepted risks:** `security_surface` is a reading of names, so it both misses and over-reports.
  A miss is covered by the scan, which always runs, and by the lead reading the diff against the
  trigger table. An agent cannot count its own turns exactly, so `Incomplete` may be missing on a
  hard stop; the missing `Findings:` line then says the same.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Pin all five agents to the mid-tier model | The skeptic and the security reader are the last check before a claim reaches a person; saving there costs wrong findings |
| Keep `inherit` and only add turn limits | The cost per run stays tied to the session model for work that follows a brief |
| The cheapest model for spec and standards | Both read a whole diff against long rule files; replays would have to show it holds |
| Let the lead pick reviewers by reading the diff | It is the prose that was there: three copies, and the diff read before any decision |
| JSON returns | The lead and the user both read the block; a fixed text shape is enough to parse the first line |

## Implementation

- `agents/harris.md`, `agents/melfi.md`, `agents/silvio.md`, `agents/paulie.md`, `agents/furio.md`.
- `shared/scripts/diff-facts.sh` with its test; `shared/references/security.md`,
  `shared/references/output.md`.
- `skills/review`, `skills/build`, `skills/handle`, `skills/debug`.

## Revisit when

- The review evals in a project's **Review evals** fact score lower after the pin: move the
  agent that lost back to the session model.
- Returns ending in `Incomplete: ran out of turns` are common for one agent: raise its limit or
  cut its brief.
- `diff-facts.sh` names `security` on most diffs, or misses a surface twice: fix the patterns, or
  let a project supply its own.
