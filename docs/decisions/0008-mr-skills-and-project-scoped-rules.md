---
id: 0008
title: Name owned skills mr-, and load the rules only from each project's vendored copy
issues: []
status: accepted
date: 2026-11-16
supersedes: []
superseded_by: [HR-0017]  # the naming half only; loading the rules from the vendored copy stands
related: ["HR-0001", "HR-0007"]
areas: [tooling]
---

# HR-0008: Name owned skills mr-, and load the rules only from each project's vendored copy

> Every skill and subagent this repo owns is named `mr-<name>` (Mahdi Rashidi), so it is clear
> in any session which skills are ours. `sync` vendors them, and the `agents/mr-*.md` subagents,
> into each project, except `mr-onboard-project`, which is global only. `install` no longer imports `house-rules.md` into `~/.claude/CLAUDE.md` and
> links only `mr-onboard-project` globally. A session gets the rules and skills from the
> project's vendored copy, and repos that have not adopted the rules (OSS forks, other people's
> repos) are left with their own conventions.

## Context

- The five skills were named `house-*`, while the owner wants one recognisable prefix for
  everything they own, including the ticket loop that is moving here from one project.
- `install` added `@~/.house-rules/house-rules.md` to `~/.claude/CLAUDE.md`. Every adopting
  project also imports `@.agents/house-rules.md`, so sessions there loaded the 133-line file
  twice, and the global and vendored skills were both listed.
- The global import also applied the comment and commit rules to OSS forks (anki, SmartTube),
  where upstream conventions must win.
- Cloud sessions never see `~/.claude` (HR-0007), so the vendored copy is the only one that
  reaches every session anyway.

## Decision

- Skills and subagents in this repo are named `mr-<name>`. `sync` removes vendored `house-*`
  and stale `mr-*` copies.
- `sync` copies `agents/mr-*.md` into `<project>/.claude/agents/` and records them in the lock.
- `install` removes any `@…house-rules.md` line from `~/.claude/CLAUDE.md`, keeps the Codex
  link, and links only `mr-onboard-project` into the global skill folders.
- `status` reports, for every project under `<root>/<org>/<repo>` with a lock file (root: `--root`, else
  `HOUSE_RULES_ROOT`, else two levels above the house-rules checkout), vendored
  files behind the source, edited copies, and missing Project facts rows.

## Consequences

- **Gains:** one prefix; no doubled rules or skill listings; forks follow upstream.
- **Costs:** a repo without a vendored copy gets no house rules until it is onboarded
  (`mr-onboard-project`). Every project needs one sync PR for the rename.
- **Accepted risks:** an old checkout still names `house-*` in its AGENTS.md until synced;
  `status` shows it as behind.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep `house-*` and use `mr-` only for new skills | Two prefixes for the same owner |
| Keep the global import for repos not yet onboarded | Doubles the rules in every adopting repo and imposes them on forks |
| Move the rules into the dotfiles repo | Projects sync from this repo's URL, and cloud sessions need a repo they can clone |

## Implementation

- `bin/house-rules.mjs` (`sync`, `install`, `status`)
- `skills/mr-*`, `skills/mr-onboard-project/SKILL.md`, `templates/AGENTS.md`

## Revisit when

- A skill here is shared with people who should not carry the owner's initials.
