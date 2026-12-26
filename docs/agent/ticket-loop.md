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

## Project

Work is tracked in the [Capo project](https://github.com/users/MRdevX/projects/1). Its Status
field is copied from each ticket's state label by `.github/workflows/project-status.yml`
([HR-0049](../decisions/0049-project-status-follows-labels.md)), so change the label, never the
Status. `gh workflow run project-status.yml` brings every ticket back in step.

| View | Answers |
| ---- | ------- |
| Board | What is happening right now, one column per state |
| Epic | How far each epic is, with its tickets nested |
| By area | What is left per workstream, in build order |
| Needs me | What is parked or waiting for a review |
| Shipped | What landed, newest first |

A ticket's **Area** and **Order** are set by hand when it is filed. Charts are under Insights.

Post a status update when an epic starts, when tickets park and when it finishes
(`ON_TRACK`, `AT_RISK`, `OFF_TRACK` or `COMPLETE`):

```bash
gh api graphql -f project="$(gh project view 1 --owner MRdevX --format json --jq .id)" -f status=ON_TRACK -f body="<one or two sentences>" -f query='mutation($project: ID!, $status: ProjectV2StatusUpdateStatus!, $body: String!) { createProjectV2StatusUpdate(input: { projectId: $project, status: $status, body: $body }) { statusUpdate { id } } }'
```
