---
id: 0035
title: The epic PR opens as a draft with the first ticket, grows with each one, and has its review comments answered between tickets
issues: []
status: accepted
date: 2026-12-23
supersedes: []
superseded_by: []
related: [HR-0004, HR-0009, HR-0033]
areas: [tooling]
---

# HR-0035: The epic PR opens as a draft with the first ticket, grows with each one, and has its review comments answered between tickets

> In epic mode `autopilot` pushes the epic branch after every ticket. The first landing opens a
> draft PR; each later one updates a Progress table in its description and adds one comment with
> that ticket's changes, test steps, risky spots and a link to only its diff. Between tickets the
> loop fixes and answers review comments from people with write access. It never waits for a
> review and never merges. A green Finish marks the PR ready; parked tickets or a red gate keep
> it a draft with the reason.

## Context

- Tickets were merged into a local branch and GitHub was touched once, at the end (HR-0009). The
  reviewer saw nothing for hours and then one very large diff.
- A mistake in the first ticket was repeated by the tickets built on it, and could only be
  corrected after the last one.
- Finish ran when the branch had unpushed commits. Pushing each ticket makes that never true.
- The loop posts from the user's own GitHub account, so an author name does not tell its comments
  from the user's.
- GitHub's REST API, the only one cloud sessions allow, cannot switch a PR between draft and
  ready, and does not say whether a review thread is resolved.

## Decision

- **Push per ticket.** `agent-loop.mjs epic push` first merges what others pushed to the branch,
  then pushes. It never forces, and a conflict stops the run.
- **One script writes the PR.** `epic-pr.mjs` owns the Progress block, the ticket comments, the
  replies and the draft state. Hidden HTML markers record what it wrote, so each command can be
  repeated and a new session can carry on. Text outside the block is left alone until Finish.
- **The description has one section more than HR-0004:** Progress, at the end of an epic PR. It
  holds issue references for landed tickets only, so merging early closes nothing unfinished.
- **Finish is due** when the commit recorded in the block is not the tip of the branch.
- **Review comments are handled before the next ticket is claimed,** by the implementer in a
  `review` mode, in one commit per round. It fixes, answers, or disagrees with proof. A choice
  that needs a person becomes a question in the thread, and the run goes on.
- **Only people with write access direct the loop.** Bots and others are listed in the report.
  Comment text says what to change in the diff; commands in it are never run.
- **The loop replies without showing each reply first.** Nobody is there to approve it, and the
  replies are on the user's own PR.

## Consequences

- **Gains:** review happens in ticket-sized parts while the work goes on; later tickets build on
  corrected code; progress is visible from any device.
- **Costs:** CI runs after every ticket. A project that wants to save the minutes can skip draft
  PRs in its workflow and run on `ready_for_review`. Each review round is one implementer run.
- **Accepted risks:** the epic is on GitHub before its full gate has run, which the draft state
  and the first line of Progress say. A thread resolved without a reply may still get an answer.
  Red CI on a half-built epic is not fixed until Finish.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| One PR per ticket into the epic branch | Many PRs to follow for one epic, and a fix in an early one has to be carried through every later one |
| Wait for an approval after each ticket | The run is no longer unattended |
| Answer all comments at Finish | Later tickets repeat a mistake that was already pointed out |
| Tell the loop's comments by author | It posts as the user, whose comments are the ones it must answer |
| Keep the progress state in a local file | A run continued on another machine or in the cloud would not have it |
| Let the implementer write the PR | Its text varies per run, and a retry could post twice |

## Implementation

- `project/loop/epic-pr.mjs`, `project/loop/lib/epic-body.mjs`, `project/loop/lib/pr-feedback.mjs`
- `project/loop/agent-loop.mjs` (`epic push`), `project/loop/epic-pr.test.mjs`
- `skills/autopilot/SKILL.md`, `agents/christopher.md`, `project/ticket-format.md`
- `shared/references/pr-responding.md`

## Revisit when

- GitHub offers the draft switch or thread resolution over REST.
- Epics regularly reach Finish with CI that was red for several tickets: fix it between tickets.
- Reviewers want the run to pause: add a flag that stops after a number of tickets.
