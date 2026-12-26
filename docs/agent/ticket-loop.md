# Ticket loop

`/autopilot` drains an epic (or, with no scope, the `agent-ready` queue) unattended; the
ticket standard is [`.agents/ticket-format.md`](../../.agents/ticket-format.md) and the machine
settings are [`ticket-loop.json`](ticket-loop.json). This page holds what differs in this
repo. `.agents/loop` and `.agents/ticket-format.md` are links to `project/`, so the loop this
repo runs is the one it ships ([HR-0048](../decisions/0048-this-repo-runs-its-own-loop.md)).

## Surfaces

| Surface | Paths | Gate line in Acceptance | Ticket-mode gate | Skill | Host tool |
| ------- | ----- | ----------------------- | ---------------- | ----- | --------- |
| plugin | everything | `npm run check` green locally | `npm run check` | none | `shellcheck`, `python3-coverage` |

A ticket that adds, renames or redescribes a skill or agent also runs
`node tools/cli/index.mjs --write`, and one that rewords a `description` runs
`claude plugin eval .` and says so in its summary.

## Size line

Epic mode: about 15 files. Workspace mode, where the ticket is its own PR: about 10 files.

## Review and cleanup

Review skill: `review`. Cleanup skill: `cleanup`.

## Settings (`ticket-loop.json`)

The keys are described in [`project/templates/ticket-loop.md`](../../project/templates/ticket-loop.md).
This repo has no install step, so `doctor` and `bootstrap` are null. It lists no
`requiredChecks`, so every ticket runs the full gate.
