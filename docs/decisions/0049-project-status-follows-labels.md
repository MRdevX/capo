---
id: 0049
title: This repo's project Status follows the loop's state labels through a workflow
issues: []
status: proposed
date: 2026-12-26
supersedes: []
superseded_by: []
related: [HR-0009, HR-0048]
areas: [tooling, ci]
---

# HR-0049: This repo's project Status follows the loop's state labels through a workflow

> The ticket loop keeps a GitHub ticket's state in a label. This repo's GitHub project shows it
> in the Status field, which boards and charts are built on. `.github/workflows/project-status.yml`
> copies the label to Status whenever an issue's labels change or it closes. The copy goes one
> way: labels stay the source of truth, and nobody edits Status by hand.

## Context

- On GitHub the loop's states are labels (`backlog`, `in-progress`, `in-review`, `blocked`), an
  open issue with none of them is `todo`, and a closed one is shipped or dropped
  (`project/loop/github.mjs`, `STATE_LABELS` and `statusOf`).
- A GitHub project's board columns, its charts and its built-in workflows read the Status field.
  A project's built-in workflows cannot set Status from a label. With label-only state, every
  ticket sat in one column until it closed.
- `GITHUB_TOKEN` "is scoped to the repository level and cannot access projects"
  ([GitHub docs](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions)),
  and a fine-grained token cannot reach a project owned by a user account
  ([GitHub docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#fine-grained-personal-access-tokens-limitations)).
  So the workflow needs a classic token with the `project` scope, stored as a repository secret.
- The repo is public, so anyone can open an issue and start the workflow.

## Decision

- **One way, labels first.** The workflow reads the issue's current state and labels when it
  runs, not the event's payload, and sets Status: closed is `Done`, then `blocked`, `in-review`,
  `in-progress`, `backlog`, and `Todo` when none is set. An issue that is not in the project yet
  is added.
- **Triggers:** an issue opened, labelled, unlabelled, closed or reopened, and a manual run that
  does every issue of this repo in the project.
- **Settings:** the repository variable `PROJECT_NUMBER` switches it on; the secret
  `PROJECT_TOKEN` is the only credential. Without the secret the run says so and passes.
- **Safety:** `permissions: {}`; no checkout and no third-party action; event values reach the
  script through `env`, never through an expression inside `run`; one run per issue at a time,
  the newest replacing the one before.
- **Pull requests** are left to the project's built-in workflows (added is `In review`, merged
  or closed is `Done`).

## Consequences

- **Gains:** the board, the charts and the views filtered by Status are true without a manual
  step, for the loop and for a person who changes a label by hand.
- **Costs:** a personal token with access to every project of its owner lives in the repo's
  secrets; one short workflow run per label change.
- **Accepted risks:** when the token expires the runs fail and Status goes stale; the manual run
  brings it back in one pass. A Status edited by hand is overwritten at the next label change.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Let the loop's GitHub script set the project field | A feature for every project that uses the loop, with its own settings and tests; this repo needs a board now |
| Build views and charts on labels only | No board columns, and charts cannot show a state the Status field does not carry |
| A GitHub App token | The docs describe it for organization projects; nothing says it reaches a user's project |
| A third-party action that edits project fields | Third-party code holding a token that can edit every project of its owner |

## Implementation

- `.github/workflows/project-status.yml`
- `docs/agent/ticket-loop.md` (the Project section)

## Revisit when

- The loop learns to set project fields itself: then this workflow goes.
- Other projects ask for the same sync: then it becomes a template in `project/templates/`.
- GitHub lets a fine-grained token or `GITHUB_TOKEN` reach a user's project.
