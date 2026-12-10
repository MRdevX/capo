---
id: 0009
title: Ship the ticket loop from house-rules, configured per project for Linear or GitHub issues
issues: []
status: accepted
date: 2026-11-16
supersedes: []
superseded_by: []
related: ["HR-0001", "HR-0008", "HR-0012"]
areas: [tooling]
---

# HR-0009: Ship the ticket loop from house-rules, configured per project for Linear or GitHub issues

> The unattended ticket loop that one project built (orchestrator skill, triage, refiner and
> implementer subagents, rank, worktree, epic-branch and merge scripts) lives here as
> `mr-ticket-loop`, `mr-ticket-refine`, `agents/mr-ticket-*.md` and `loop/`. `sync` vendors the
> scripts to `.agents/loop/` and the ticket standard to `.agents/ticket-format.md`. A project
> opts in with `docs/agent/ticket-loop.json` (tracker, team, states, commands) and
> `docs/agent/ticket-loop.md` (surfaces, gate lines, skills, size line). Linear goes through
> `linear.mjs` or the Linear MCP; GitHub issues through `github.mjs`, which uses REST only and
> represents states as labels.

## Context

- That project's loop (three of its own decision records) drains Linear epics into one local
  epic branch and one PR. Only that project could use it: its ticket prefix, states and the
  worktree bootstrap were hard-coded, and the scripts lived in its repo.
- Four other projects track work in GitHub issues; another uses Linear with its own lighter
  skills.
- Cloud sessions block GraphQL (`gh issue`, `gh pr`), so a GitHub client must use REST.
- GitHub issues have sub-issues and `blocked_by` dependencies over REST, but no workflow states.

## Decision

- The loop's logic is generic; what differs per project is data in `docs/agent/ticket-loop.json`
  and prose in `docs/agent/ticket-loop.md`.
- Ids are `<TEAM>-n` on Linear and `#n` on GitHub; merge subjects end in `(<id>)`, worktrees are
  `.claude/worktrees/<id>` (`gh-n` for GitHub).
- GitHub states are the labels `backlog`, `in-progress`, `in-review`, `blocked`; an open issue
  with none is `todo`; closed completed is shipped, closed not planned is dropped. Branches are
  `feature/<n>-<slug>`.
- The project-specific gate per surface, skills, devices and size line stay in the project.

## Consequences

- **Gains:** every repo can run the loop; one place to fix it; the GitHub path works from cloud
  sessions.
- **Costs:** a second config file per project; that project moves its loop onto the shared one.
- **Accepted risks:** GitHub's `startedAt` is the issue's last update, so a stale claim is
  detected later than on Linear.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the loop in its original project, copy it per repo | Copies drift; fixes land in one repo only |
| GitHub Projects v2 for states | GraphQL only, blocked in cloud sessions |
| Put tracker settings in the Project facts table | Scripts need structured data; prose rows are for people |

## Implementation

- `loop/`, `skills/mr-ticket-loop`, `skills/mr-ticket-refine`, `agents/mr-ticket-*.md`
- `templates/ticket-format.md`, `templates/ticket-loop.{md,json}`, `bin/house-rules.mjs` (`sync`)

## Revisit when

- GitHub adds REST workflow states for issues, or a project needs a third tracker.
