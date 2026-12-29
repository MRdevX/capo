# The full gate on a ready PR

For a project whose `ticket-loop.json` lists `requiredChecks`. Its full gate may skip drafts, so it runs once, when the epic PR is marked ready, and nobody waits for green on a draft. Why: HR-0050.

## The PR stays a draft

Tickets are still parked, waiting, skipped or unclaimed, or `finish` returned a `note` because GitHub refused the switch. Do not wait. The report says that the full gate has not run and starts when the PR is marked ready.

## The PR is ready

Keep the epic worktree open and wait in the background, for an hour at most:

```bash
for _ in $(seq 60); do sleep 60; node .agents/loop/epic-pr.mjs status <epic-branch> | grep -q '"pending"' || break; done
```

Then read `status` again:

- **`green`**: done.
- **`red`**: dispatch the implementer with `mode: review`, the epic worktree, the `failing` checks and the gate lines. It returned a `commit`: `epic push`, file its `debt`, `finish` once more without `--title` and `--body-file` so the PR records the new commit, and wait again. The push starts the gate, since the PR is ready.
- **Still `pending`**: leave the PR ready and report which checks have not reported.
- **`MERGED` or `CLOSED`**: tell the user and stop.
- **A draft again**: a person took it back. Stop waiting and report it.

At most two such rounds. Red after the second, or a round that returned no `commit`: `finish --gate red --draft-reason "<check>: <failure in one line>"`, which returns the PR to draft, and report it. Finish does not run again in this run. The `Epic PR finished` comment is posted only after green.

## Workspace mode

`agent-merge.mjs merge <pr>` marks the PR ready and then waits for the checks itself. Without `--auto-merge` the PR stays a draft: the report says that its full gate starts when a person marks it ready.
