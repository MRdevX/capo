---
id: 0046
title: The loop checks every ticket against its Acceptance with the spec reviewer before it lands
issues: []
status: accepted
date: 2026-12-26
supersedes: []
superseded_by: []
related: [HR-0009, HR-0021, HR-0025, HR-0035]
areas: [tooling]
---

# HR-0046: The loop checks every ticket against its Acceptance with the spec reviewer before it lands

> After the implementer returns a finished ticket and before it lands, `autopilot` starts `melfi`
> with the ticket as the spec and the ticket's diff. Blocking findings go back to the implementer
> for one fix round and one re-check; findings that remain park the ticket. `melfi` also returns
> one coverage line per Acceptance bullet. The ticket stays the spec: no new artifact, no new
> skill.

## Context

- In a session, `handle`, `build` and `review` start `melfi` on the diff. In the loop nobody
  does: `rg -l melfi skills agents` on 2026-12-26 lists `handle`, `build`, `review` and `ticket`,
  and not `autopilot`.
- The implementer cannot start agents (`disallowedTools: Agent` in `agents/christopher.md`), and
  its step 6 reviews its own diff. Finish reviews the combined diff the same way. So in the loop
  the author of the code is the only one who compares it with the ticket.
- A project that drains its epics with the loop reported the same gap as the one with the
  largest effect on whether the result matches the ticket.
- Writing about spec-driven development agrees on one point more than any other: the code is
  checked against the spec by someone who did not write it
  ([Claude Code best practices](https://code.claude.com/docs/en/best-practices#review-against-your-spec),
  [OpenSpec, reviewing changes](https://github.com/Fission-AI/OpenSpec/blob/main/docs/reviewing-changes.md)).
- `melfi` reports findings only. A ticket with eight Acceptance bullets and `Findings: none`
  does not say which bullets she judged.
- HR-0025 turned down the skeptic on every loop decision because it doubles the cost of each
  one. `melfi` is pinned to the mid-tier model with 20 turns (HR-0021), and runs once per ticket,
  not once per decision.
- `skills/autopilot/SKILL.md` is 238 lines of the 250 the lint allows.

## Decision

- **Where.** In both modes, after the implementer returns `shipped` and before the Land step.
  In workspace mode that is after the ticket's PR is open and before `--auto-merge` merges it.
- **What she gets.** The diff command for the ticket (`git diff <base>...HEAD` in the ticket's
  worktree), the commit list, and the ticket description written to a scratchpad file. There is
  no plan file in the loop.
- **Coverage.** After the findings block, `melfi` returns `Coverage:` with one line per
  Acceptance bullet, in the ticket's order: `met`, `not met` or `not judged`, and where. The
  first line of her return stays `Findings: <n> | none` (HR-0021). The gate line is `not judged`
  by her: the implementer's `gate` return is its evidence.
- **Blocking findings** are `missing`, `partial`, `wrong` and `proof gap`. The implementer runs
  once more in the same worktree with them, then `melfi` once more. What is still open parks the
  ticket, and the `Parked` comment carries her findings.
- **`not asked for`** never blocks and never parks. It goes into the ticket's summary on the
  epic PR, for the person who reviews it.
- **Finish** does not start her again: every ticket in the branch was checked when it landed.
- **The detail** lives in `skills/autopilot/references/spec-check.md`; `SKILL.md` gets one step
  that links to it.

## Consequences

- **Gains:** a ticket that misses a bullet is caught before later tickets build on it; the
  person reviewing the epic PR sees, per ticket, which bullets were judged and how.
- **Costs:** one mid-tier run per ticket, two when there is a fix round. A ticket can now park
  on a finding the implementer could not fix.
- **Accepted risks:** a mid-tier reviewer can raise a finding that is wrong, and a ticket parks
  for it. The `Parked` comment quotes the finding, so a person can un-park it with one reply. If
  wrong findings become common, the skeptic judges them first, at HR-0025's cost.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Let the implementer start `melfi` itself | The lead starts the reviewers (HR-0021), and the author would brief the reviewer of its own work |
| Check only the combined diff at Finish | A miss sits under every later ticket, and a finding can no longer be tied to one ticket |
| The skeptic instead, on the session model | HR-0025's cost argument, for a check that follows a brief |
| A `specCheck` setting to switch it off | No project has asked for it; a setting nobody uses is one more thing to document |
| Numbered criterion ids (`AC1`) through ticket, test and report | The ticket's own bullet order already gives the coverage lines a key |

## Implementation

- `agents/melfi.md` (the `Coverage:` block)
- `skills/autopilot/SKILL.md`, `skills/autopilot/references/spec-check.md`
- `agents/christopher.md` (a fix round that takes findings)
- `project/ticket-format.md` (what a `Parked` comment carries after a spec check)

## Revisit when

- Across several runs the check finds nothing the implementer's own review missed.
- Tickets park on findings a person then overrules more often than not.
- A project wants the check off, or only for some surfaces.
