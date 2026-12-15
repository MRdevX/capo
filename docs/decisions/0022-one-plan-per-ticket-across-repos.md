---
id: 0022
title: A ticket has one plan wherever its repos live, and lands producer before consumer
issues: []
status: accepted
date: 2026-12-15
supersedes: []
superseded_by: []
related: [HR-0011]
areas: [tooling]
---

# HR-0022: A ticket has one plan wherever its repos live, and lands producer before consumer

> A ticket that changes several repos keeps one plan file. `plan-path.sh` finds it from any of
> those repos or from the workspace folder that holds them, and `PLAN_ROOT` gives a workspace one
> plans folder. The plan's Status has one row per repo, the repos land producer before consumer,
> and each repo gets its own PR, linked to the ticket and to its siblings.

## Context

- One ticket often changes a producer (an API, a proto, a package, a shared CI template) and the
  repos that consume it. They sit side by side in one workspace folder that is not itself a repo.
- `plan-path.sh` put the plan in the main checkout of the repo the shell was in. A session
  started in the workspace folder failed, and two repos got two unrelated plans for one ticket.
- The plan template had a single Branch, Worktree and PR, and `build` and `pr` assumed one repo,
  so the order between repos and the links between their PRs lived only in the chat.

## Decision

- **One plan per ticket.** `plan-path.sh <KEY>` resolves, first match wins:

  | # | When | Plan path |
  | - | ---- | --------- |
  | 1 | `PLAN_ROOT` is set | `$PLAN_ROOT/<KEY>.md`, folder created |
  | 2 | inside a git repo | the main checkout's `docs/plans/<KEY>.md`, as before |
  | 3 | in a folder that is no repo and holds repos as direct children | `<folder>/docs/plans/<KEY>.md` |
  | 4 | anywhere else | exit 1 with a message |

- **An existing plan wins over a new one.** When the resolved file does not exist but the key has
  a plan in the repo, the workspace folder or a sibling repo's `docs/plans/`, that path is
  printed, with a note on stderr.
- **Status has a row per repo** (Repo, Branch, Worktree, PR, State), in landing order. The
  Changes table gets a Repo column only when the plan spans repos.
- **Producer before consumer.** The repo that defines the contract, schema, API, proto, package
  or shared CI template lands first. The **Consumers** fact tells the two apart.
- **One PR per repo.** `build` works repo by repo with each repo's own Gate and builds a consumer
  against the producer's change. `pr` opens one draft PR per repo in the same order; each body
  carries the ticket reference and lists its sibling PRs with their role.
- A one-repo ticket in a one-repo checkout behaves as before.

## Consequences

- **Gains:** a session can start in any of the repos or in the workspace folder and find the same
  state; the order and the cross-links are written down once.
- **Costs:** the Status block has two shapes of SHA bookkeeping (lines for one repo, the State
  column for several); a plan in the workspace folder is not removed with any repo.
- **Accepted risks:** the sibling lookup matches by file name only. Two unrelated repos under one
  parent folder that both use bare issue numbers as keys can meet on the same number; the stderr
  note is the signal, and `PLAN_ROOT` or a key with a prefix avoids it.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A plan per repo | It is what happened by accident: the criteria, decisions and order are split, and neither file says the other exists |
| A meta-repo that holds the plans (or the repos as submodules) | One more repo to create, clone and keep in step for every workspace; most workspaces are a plain folder, and `PLAN_ROOT` can point at such a repo where one exists |
| One PR for the whole ticket | A PR belongs to one repo; the repos release on their own schedules |
| Always the workspace folder, never the repo | Breaks every existing one-repo plan and needs a workspace where there is none |

## Implementation

- `shared/scripts/plan-path.sh` with its test.
- `skills/plan` (Status rows, Repo column, "More than one repo"), `skills/build`, `skills/pr`,
  `skills/handle`.

## Revisit when

- A workspace nests its repos deeper than direct children, or a ticket spans workspaces.
- Plans need to be shared between people: then `PLAN_ROOT` inside a tracked folder, or the
  tracker, becomes the home, and the gitignored default is the fallback.
- The false match on bare issue numbers is seen in practice: then scope the lookup to the repos a
  workspace names.
