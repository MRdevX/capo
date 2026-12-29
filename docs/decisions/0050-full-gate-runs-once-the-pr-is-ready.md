---
id: 0050
title: The full gate runs once, when the PR is marked ready, and nothing before it repeats that work
issues: []
status: accepted
date: 2026-12-29
supersedes: [HR-0036]  # the Finish bullet and the gate on every push only; the switch, a ticket's checks and red-first stand
superseded_by: []
related: [HR-0009, HR-0035, HR-0046]
areas: [tooling]
---

# HR-0050: The full gate runs once, when the PR is marked ready, and nothing before it repeats that work

> In a project whose `ticket-loop.json` lists `requiredChecks`, CI may skip the full gate on draft
> PRs. A ticket runs its quick checks once and is not reviewed by its own author. Finish reviews
> the combined diff, re-checks only what the merge or its fixes touched, marks the PR ready and
> waits for the gate there. Red gets two fix rounds, then the PR goes back to draft. `/verify`
> before a commit only confirms the ticket's checks. Projects without `requiredChecks` keep the
> full gate and the self-review per ticket.

## Context

- HR-0036 took the full gate out of the ticket, but the PR still ran it on every push, and Finish
  ran it once more on the machine. It listed as a risk that a project skipping drafts in CI gets no
  full gate before Finish.
- Measured in one project over three days: the implementer used 56% of all tokens and ran about 12
  checks per ticket, although 135 tickets needed only 141 dispatches. Its first result was nearly
  always the one that landed.
- Since HR-0046 the spec reviewer reads every ticket's diff, and Finish reviews the combined one.
  The implementer's review of its own diff is a third read, by the author.
- `/verify` is written for deployed tickets, but agent tools also ask for it before a commit. In the
  same three days it was loaded 94 times for that, each time with all its steps.
- Marking a PR ready starts its workflow on a commit that already has a skipped or cancelled run.
  GitHub's check-runs endpoint lists the runs of both, so an old cancelled run could hold a passed
  gate at red or pending.

## Decision

- **`requiredChecks` stays the switch.** With it, all of the following holds; without it, a ticket,
  Finish and the merge work as before.
- **Ticket:** the quick checks of HR-0036, once, on the finished diff, plus the security scan. No
  self-review. The spec check stays.
- **Finish:** merge `origin/main`, review the combined diff, run quick checks only for what the
  merge or its own fixes touched. No full gate on the machine.
- **Ready starts the gate.** The loop pushes, marks the PR ready and waits for `requiredChecks` in
  the background. Red goes to the implementer in `mode: review`, at most twice, then
  `finish --gate red` returns the PR to draft with the reason.
- **An epic with parked tickets stays a draft,** and its report says the full gate has not run.
- **Workspace mode:** `agent-merge.mjs merge` marks a draft ready before it waits.
- **A skipped required check is pending,** never a pass. Of several runs of one check on a commit,
  the newest per workflow and event counts.
- **The PR text never says the full gate passed** when the PR is what runs it.
- **`finish --gate red` returns a ready PR to draft in every project:** a red PR is not ready.
- **`/verify` before a commit** confirms that the ticket's checks passed on this diff, runs only a
  missing one and stops. The steps for a shipped ticket move to a reference it does not open then.

## Consequences

- **Gains:** one full gate per epic when it is green, instead of one per push and one at Finish;
  shorter tickets; `/verify` before a commit costs a few lines.
- **Costs:** a failure across tickets shows up at the end, on the combined diff, and is harder to
  tie to one ticket. The run waits for the gate after its last ticket.
- **Accepted risks:** a mistake the self-review would have caught reaches Finish. An epic that stays
  a draft may sit without a full gate; its PR and report say so.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the gate on every push to a draft | Most of those runs are superseded by the next ticket's push |
| Keep the full gate at Finish as well | The same commit would pass the same gate twice within minutes |
| Drop the spec check instead of the self-review | The author would be the only reader of a ticket's diff again (HR-0046) |
| Drop the review of the combined diff | Nothing else looks for defects between tickets |
| Stop asking for `/verify` before a commit | The request comes from the agent tool, not from these rules |
| A new setting for projects that skip drafts | The loop behaves the same either way: marking ready, then waiting, is right for both |

## Implementation

- `project/loop/epic-pr.mjs`, `project/loop/agent-merge.mjs`, `project/loop/lib/epic-body.mjs`,
  `project/loop/lib/checks.mjs`, `project/loop/lib/gh.mjs`
- `skills/autopilot/SKILL.md`, `skills/autopilot/references/ready-gate.md`, `agents/christopher.md`
- `skills/verify/SKILL.md`, `skills/verify/references/shipped-ticket.md`
- `skills/pr/SKILL.md`, `house-rules.md` section 7, `project/templates/ticket-loop.md`

## Revisit when

- The gate on a ready epic is red more often than not: bring back a gate between tickets.
- Finish regularly fixes defects that belong to a single ticket: bring back the self-review.
