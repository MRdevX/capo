---
id: 0001
title: House rules live in their own repo and are vendored into each project
issues: []
status: accepted
date: 2026-10-13
supersedes: []
superseded_by: []
related: [HR-0002, HR-0003, HR-0004]
areas: [tooling]
---

# HR-0001: House rules live in their own repo and are vendored into each project

> `house-rules.md` and the `house-*` skills are written once, here. Each project commits a copy
> under `.agents/` with `house-rules sync`, plus a lock file with one hash per file. The
> project's tooling fails when the copy no longer matches the lock, so edits go upstream. A
> project's `AGENTS.md` adds a **Project facts** table that the generic skills read.
> `house-rules install` links the same files into a person's global agent config.

## Context

The rules started in one project, project A (`AGENTS.md`, project-prefixed skills,
`.cursor/rules`), and were copied by hand into project B. The copies drifted within weeks: A said
"minimal diffs, no drive-by refactors" while B said "boy-scout cleanup in its own commit". A's PR
template had four sections and B's had five.

Project B then became the canonical source (one of its own decision records), with a global
installer. That left A's colleagues needing a clone of B to get the rules, and put rule changes
for every project into B's review queue. B's record named this as its revisit trigger.

The three agent tools load files from different places (checked 2026-10-13):

| Tool | Global instructions | Global skills | Repo skills |
| ---- | ------------------- | ------------- | ----------- |
| Claude Code | `~/.claude/CLAUDE.md` (supports `@path` imports) | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.codex/AGENTS.md` | `~/.agents/skills/` | `.agents/skills/` |
| Cursor | user rules (UI only) | none | `.cursor/skills/` |

## Decision

- The canonical rules and generic skills live in this repo.
- Each project vendors them with `house-rules sync`. The copy is committed, so a colleague who
  clones the project, and CI, have the rules with no extra step.
- `.agents/house-rules.lock.json` records a sha256 per vendored file. The project's agent-tooling
  check fails on any difference.
- Project-specific facts (gate, issue references, slice layout, endpoint sources, decision
  filenames, stack doc) live in the project's `AGENTS.md` → **Project facts**. Skills read them
  instead of hard-coding one project's answer.
- `house-rules install` links the rules and skills into `~/.claude` and `~/.codex` /
  `~/.agents` for personal use across all repos.

## Consequences

- **Gains:** one place to change a rule; projects and colleagues get it without cloning another
  project; the lock makes drift fail loudly instead of silently.
- **Costs:** a rule change needs a PR here plus a sync commit in each project. Two copies exist
  on disk.
- **Accepted risks:** a project forgets to sync and runs older rules. The lock records the
  source commit, so the gap is visible; sync when it matters.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep project B canonical | Colleagues on other projects need a clone of B; rule changes queue behind B's reviews |
| Git submodule | Every clone and worktree needs `git submodule update`; agents and CI often skip it |
| Hand-copy into each project | Already drifted once between projects A and B |
| Install from npm | Publishing overhead for markdown files; the copy still has to land in the repo for agents |

## Implementation

- `house-rules.md`, `skills/house-*`, `templates/`
- `bin/house-rules.mjs` (`sync`, `install`)

## Revisit when

- An agent tool gains shared rule packages that all three tools understand.
- More than about five projects consume the rules and manual syncs start lagging: add a
  scheduled sync PR.
