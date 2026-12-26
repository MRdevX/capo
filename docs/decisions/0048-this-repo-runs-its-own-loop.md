---
id: 0048
title: This repo runs its own ticket loop through links into project/
issues: []
status: proposed
date: 2026-12-26
supersedes: []
superseded_by: []
related: [HR-0009, HR-0015, HR-0031]
areas: [tooling]
---

# HR-0048: This repo runs its own ticket loop through links into project/

> This repo is set up for `/autopilot` like any project: `docs/agent/ticket-loop.md` and
> `docs/agent/ticket-loop.json`, GitHub issues as the tracker. `.agents/loop` and
> `.agents/ticket-format.md` are symbolic links to `project/loop` and `project/ticket-format.md`,
> not copies, so the loop that works on this repo is always the one it ships.

## Context

- `autopilot` stops at its first step when `docs/agent/ticket-loop.json` is missing, and reads
  its scripts from `.agents/loop` (`skills/autopilot/SKILL.md`). This repo had neither, so its
  own changes could not be run through the loop it ships.
- `sync` copies `project/loop` into a project's `.agents/loop` (`tools/cli/install-map.mjs`). A
  copy inside this repo would be a second set of the same files, which `npm test` would also
  pick up, and it would go stale with the first edit to `project/loop`.
- `project/loop/lib/config.mjs` finds the checkout from the script's real path, two folders up.
  For `project/loop` that is the repo root, the same as for `.agents/loop` in a project.
  Measured on 2026-12-26: `node .agents/loop/tracker.mjs whoami` and
  `node .agents/loop/preflight.mjs` both exit 0 through the links.

## Decision

- **Links, not copies.** `.agents/loop → ../project/loop` and
  `.agents/ticket-format.md → ../project/ticket-format.md` are committed as symbolic links.
- **One surface.** `docs/agent/ticket-loop.md` names one surface, `plugin`, whose gate is
  `npm run check`. No `requiredChecks`: each ticket runs the full gate.
- **GitHub issues are the tracker,** with the loop's state labels (`backlog`, `in-progress`,
  `in-review`, `blocked`) and the ready label `agent-ready`.
- **`sync` is never run on this repo.** Everything else a project gets from it (hooks, agent
  copies, the rules link) is not set up here.

## Consequences

- **Gains:** changes to this repo can be written as tickets and drained by the loop; a loop
  change is exercised on the repo that makes it.
- **Costs:** `.agents/` and `docs/agent/` ship with the plugin, since the plugin is the repo
  root (HR-0031). A ticket that breaks a loop script breaks the loop that is running it.
- **Accepted risks:** a checkout on a file system without symbolic links gets plain text files
  in `.agents/`; the loop then fails at its first script, and nothing else is affected. If the
  plugin directory's scan rejects the links, they move behind an ignore rule and are created by
  a setup script.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Run `sync --project=.` and commit the copies | Two copies of every loop file in one repo, both run by the tests, and stale after the next loop edit |
| Teach the skill a second `$LOOP` path for this repo | A special case in a shipped skill for one repo |
| Keep making this repo's changes by hand | The loop's own repo stays the one place it is never tried |

## Implementation

- `.agents/loop`, `.agents/ticket-format.md` (links)
- `docs/agent/ticket-loop.md`, `docs/agent/ticket-loop.json`

## Revisit when

- The plugin directory or `claude plugin validate` rejects the links.
- A loop change needs the old loop to land it: then the run uses the main checkout's scripts.
