---
id: 0030
title: Keep retro out of projects, as a skill only a machine install gets
issues: []
status: accepted
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0011, HR-0015]
areas: [tooling]
---

# HR-0030: Keep retro out of projects, as a skill only a machine install gets

> `retro` joins `onboard` in `machineSkills` in `tools/cli/install-map.mjs`. `install --global` and
> the plugin still provide it; `sync` no longer copies it into projects, and removes the copy a
> project already has on its next run, through the lock. No project destination moves.

## Context

- `retro` maintains capo itself: it mines the user's transcripts across all projects and proposes
  edits to capo's skills, agents and hooks.
- Its scripts assume capo's layout: `usage.sh` lists `agents/` beside the `skills/` folder it runs
  from. In a project, `.agents/skills/retro` has no `agents/` beside it (subagents land in
  `.claude/agents/`), so the "never run" list is wrong there.
- A vendored copy in every project adds a skill that reads data from outside the project.

## Decision

- **Machine only.** `machineSkills = ['onboard', 'retro']`. `sync` skips both; `install` links
  them on every machine; the plugin ships them as it ships every skill.
- **Cleanup.** No special code: `retro`'s files are in each project's previous lock and not in the
  new one, so `sync` removes them.
- **Paths.** `usage.sh` resolves its folder with `cd -P`, so it finds `agents/` beside the physical
  `skills/` folder from a global link and from the plugin cache.

## Consequences

- **Gains:** projects stop carrying a skill they cannot run correctly; the vendored tree shrinks.
- **Costs:** a user who only works from a project checkout, with no global install or plugin, loses
  `retro`.
- **Accepted risks:** a project that edited its vendored `retro` loses the edit on sync, as with
  any vendored file.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep vendoring it and teach `usage.sh` the project layout | Keeps a capo-maintenance skill in every project for a job done once a month from one machine |
| Delete `retro` | It is the only skill that measures which skills are used |

## Implementation

- `tools/cli/install-map.mjs`, `tools/cli/house-rules.test.mjs`
- `skills/retro/scripts/usage.sh`

## Revisit when

- Projects need skills of their own measured, which would make `retro` read the project layout.
