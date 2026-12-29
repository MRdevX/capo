---
id: 0036
title: Epic tickets run quick checks when the PR runs the full gate, and the loop fixes a red PR before the next ticket
issues: []
status: accepted
date: 2026-12-23
supersedes: []
superseded_by: [HR-0050]  # the Finish bullet and the gate on every push only; the switch, a ticket's checks and red-first stand
related: [HR-0009, HR-0033, HR-0035]
areas: [tooling]
---

# HR-0036: Epic tickets run quick checks when the PR runs the full gate, and the loop fixes a red PR before the next ticket

> In epic mode, a project whose `ticket-loop.json` lists `requiredChecks` gets its full gate from
> the epic PR, on every push, and from Finish. Its tickets run only lint, typecheck and the tests
> of the workspaces they change. Between tickets the loop reads the PR's checks and fixes a red
> one before it claims the next ticket. Projects without `requiredChecks` keep the full gate per
> ticket.

## Context

- Since HR-0035 every landed ticket is pushed to a draft PR. Where CI runs the gate there, the
  same gate ran twice per ticket: once in the implementer, once on the PR.
- In one six-ticket run the local gate took about 10 of the 16 minutes a small ticket needed.
- HR-0035 accepted that red CI on a half-built epic waits until Finish. With the full gate gone
  from the ticket, that would let a failure sit under every later ticket.

## Decision

- **`requiredChecks` is the switch.** It already names the checks a merge waits for, so the
  project has said that its PR runs the gate. There is no new setting.
- **A ticket's checks** are the Ticket-mode gate column of `ticket-loop.md`, else lint, typecheck
  and the tests of each changed workspace. A suite that CI does not run is still run by the ticket
  that changes it.
- **`epic-pr.mjs status` returns `checks`:** `green`, `pending` or `red`, with the failed checks.
  A cancelled run counts as pending, because the next push cancels the one before.
- **Red is fixed first,** in the same implementer run as open review comments. The loop never
  waits for a pending check. A second red with no green between ends claiming, and Finish decides.
- **Finish is unchanged:** the full gate, run locally, on the combined branch. So are workspace
  mode's PRs.

## Consequences

- **Gains:** a ticket costs its own checks and not the whole gate; a red PR is noticed during
  the run.
- **Costs:** a failure outside the changed workspaces shows up after the ticket has landed, and is
  fixed in a commit of its own on the epic branch.
- **Accepted risks:** the next ticket may start before the PR has reported on the last one. A
  project that lists `requiredChecks` but skips drafts in CI gets no full gate before Finish.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Wait for the PR's gate before each claim | Saves nothing: the same minutes pass, only on the runner |
| Drop the local gate at Finish and trust the PR | Finish must fix what it finds before it pushes, and its merge of `main` is not on the PR yet |
| A new `ticketGate` setting | It would repeat what `requiredChecks` and the Ticket-mode gate column already say |
| Quick checks in every project | Without CI on the PR, nothing would run the full gate until Finish |

## Implementation

- `project/loop/epic-pr.mjs` (`status`), `project/loop/lib/checks.mjs`
- `skills/autopilot/SKILL.md`, `agents/christopher.md`, `project/templates/ticket-loop.md`

## Revisit when

- Epics often need a commit that repairs an earlier ticket: widen the ticket's checks.
- Finish is regularly red after a green PR.
