---
id: 0006
title: Reuse shared local resources and clean up what a change creates
issues: []
status: accepted
date: 2026-11-15
supersedes: []
superseded_by: []
related: []
areas: [tooling]
---

# HR-0006: Reuse shared local resources and clean up what a change creates

> Agents reuse one set of caches, containers, simulators, and emulators per machine, keep build
> output inside the worktree, and remove the worktrees, branches, and databases they create once
> the work is merged or dropped. Each project has one cleanup command that lists what it would
> remove by default.

## Context

Agents running unattended work in a fresh worktree per task. Each run left a full dependency
install, build output in global tool folders (Xcode DerivedData), test databases, and worktrees
nobody removed. When a named simulator was missing, agents created their own, one per feature.
A laptop's disk filled within days, and the cleanup was manual and risky: it was unclear which
worktrees still held unpushed work.

## Decision

- Shared resources per machine: package store, build caches, the database container, and the
  generic named devices listed in each project's Project facts (**Devices**).
- A device is created only when the named one is missing, under that exact name.
- Build output is directed into the worktree, so removing the worktree reclaims it.
- The tool or agent that creates a worktree, branch, container, or database removes it once the
  work is merged or dropped. Uncommitted or unpushed work is kept and reported.
- One cleanup command per project (**Cleanup**), dry run by default.

## Consequences

- **Gains:** disk use stays flat across runs; the same devices and caches serve every project.
- **Costs:** a task may need to recreate a removed worktree, which is one install from the
  shared store.
- **Accepted risks:** idle detection can miss a worktree a person still uses but has not touched.
  Only clean, pushed worktrees are removed automatically, so nothing unrecoverable is lost.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A device per worktree or feature | Each one costs gigabytes and none is ever reused |
| Periodic manual cleanup | It does not happen until the disk is full, and it is unclear what is safe to delete |
| Global build folders, swept by age | Sweeping by age cannot tell live projects from deleted ones |

## Implementation

- `house-rules.md` §8, Project facts rows **Devices** and **Cleanup** in §9

## Revisit when

- Worktrees stop being the unit of agent work, or a tool shares build output safely across them.
