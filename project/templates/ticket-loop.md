# Ticket loop

`/autopilot` drains an epic (or, with no scope, the `agent-ready` queue) unattended; the
ticket standard is [`.agents/ticket-format.md`](../../.agents/ticket-format.md) and the machine
settings are [`ticket-loop.json`](ticket-loop.json). This page holds what differs in this
project.

## Surfaces

| Surface | Paths | Gate line in Acceptance | Ticket-mode gate | Skill | Host tool |
| ------- | ----- | ----------------------- | ---------------- | ----- | --------- |
| <name> | `<paths>` | `<gate>` green locally | `<lint, typecheck and tests of the changed workspace>`, or `<gate scoped to --base>` without `requiredChecks` | `<skill>` | <tool or none> |

## Size line

Epic mode: about 30 files and at most 4 apps or workspaces. Workspace mode, where the ticket is
its own PR: about 15 files and at most 3.

## Review and cleanup

Review skill: `review`. Cleanup skill: `cleanup`.

## Settings (`ticket-loop.json`)

| Key | Meaning |
| --- | ------- |
| `tracker` | `linear` or `github` |
| `trackers` | Instead of `tracker`, both at once: `{ "linear": { "team": "ABC" }, "github": {} }`. The id's shape routes each call (`.agents/loop/tracker.mjs`) |
| `default` | With `trackers`: where a new ticket goes when no parent or `--tracker` says otherwise |
| `team` | Linear team key (`ABC`); ids are `<team>-n`. GitHub ids are `#n` |
| `readyLabel` | Label that admits a ticket to the workspace run (default `agent-ready`) |
| `states` | State names the loop uses, for both trackers (on GitHub a state is a label), when they differ from `Backlog`, `Todo`, `In Progress`, `In Review`, `Blocked`, `shipped: ["Done"]`, `dropped: ["Canceled", "Duplicate"]` |
| `doctor` | Precondition check run once per loop, or null |
| `bootstrap` | Run in each new worktree (install deps, seed env files), or null |
| `cleanup` | Run before and after a loop to free disk, or null |
| `mainWorkflow` | Workflow file whose last run on `main` must be green in workspace mode; null checks the latest run of any workflow |
| `requiredChecks` | Check names (the job name, as `gh pr checks` lists it) that must have passed before `agent-merge.mjs` merges a PR. A listed check that has not reported yet keeps the PR pending until it does or the merge times out; without the key, a PR with no Actions check counts as green after the grace window. In epic mode it also says the PR runs the full gate: tickets and Finish then run quick checks only, and a red check is fixed before the next ticket. The gate may skip drafts: a skipped check stays pending, and the loop marks the PR ready to start it, then waits (`agent-merge.mjs merge` does the same for a ticket's PR). For that the workflow must also run on `ready_for_review` |
