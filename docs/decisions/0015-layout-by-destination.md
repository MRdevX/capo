---
id: 0015
title: The repo is laid out by where each file lands, shared files have one home, and the installer reads one map
issues: []
status: accepted
date: 2026-12-10
supersedes: []
superseded_by: [HR-0028]  # the one-entry-point bullet only; the layout, the map and frozen project destinations stand
related: [HR-0001, HR-0011, HR-0013]
areas: [tooling]
---

# HR-0015: The repo is laid out by where each file lands, shared files have one home, and the installer reads one map

> Top-level folders say where their content ends up: `skills/` and `agents/` are installed,
> `shared/` holds what two or more of them use and travels with them, `project/` is copied into
> a project, `user/` is set up on a machine, `tools/` and `docs/` go
> nowhere. Every source and destination path is declared once, in
> `tools/cli/install-map.mjs`. What a project receives does not change, so no project has to
> migrate.

## Context

- Ten top-level folders, and the name of none of them said whether its content was installed
  globally, copied into a project, or only used here. `hooks/` and `user-hooks/` differed by
  who installs them, which only the README explained. `templates/` held templates, a vendored
  standard and a script. `cloud/` held one file for the machine and one for projects.
- The `mr-work` skill doubled as a library: eight skills, three agents and the rules reached
  into its `references/` and `scripts/`, cited in three styles (prose, relative link, a
  `<mr-ticket>` placeholder). Nothing checked that a citation still pointed at a file.
- Source paths were hard-coded in six places: the installer, the index generator, the settings
  merge, the test globs, one test and one skill. A move meant finding all six.
- `sync` left test files and fixtures of skills in every project, and cleaned up removed files
  only under `.agents/loop/`.
- The required Project facts were listed in the rules, the installer and the template; the
  template had fallen behind, so a freshly onboarded project reported drift.

## Decision

- **Folders by destination.** `skills/`, `agents/`: installed or vendored. `project/`: mirrors
  what `sync` puts in a project's `.agents/` (`hooks/`, `loop/`, `cloud-session-start.sh`),
  plus `templates/` that onboarding copies by hand. `user/`: machine-level, set up by hand
  (`hooks/outbound-gate`, `cloud/setup.sh`). `tools/`: the CLI and its tests. `docs/`: decision
  records.
- **Shared files have one home.** A reference or script used by one skill stays in that skill.
  Used by two or more skills or agents, it lives in `shared/references/` or `shared/scripts/`,
  named by subject (`review-posting.md`, not `posting.md`). `shared/` sits beside `skills/` in
  every layout: `~/.claude/shared` (a link, with `install --global`), `.agents/shared` (a copy,
  with `sync`) and `.claude/shared` (a relative link to it, for the subagents).
- **One way to cite.** A relative Markdown link, always. Inside a fenced command, where a link
  cannot go, `<shared>/scripts/...`, defined once in the file that uses it.
- **Destinations are frozen.** `.agents/house-rules.md`, `.agents/hooks/`, `.agents/loop/`,
  `.agents/ticket-format.md`, `.agents/cloud-session-start.sh`, `.agents/skills/` and
  `.claude/agents/` keep their paths; `.agents/shared/` is the one addition. A project's hook wiring and docs stay valid.
- **One map.** `tools/cli/install-map.mjs` holds the source paths, the project paths, the test
  filter and the required fact list. Code that needs a path imports it.
- **One entry point.** `bin/house-rules.mjs` stays, as a one-line import of the CLI, because
  project wrappers and install scripts call that path.
- **Tests stay home.** `sync` never copies `*.test.*` files or a `tests/` or `fixtures/` folder.
- **The lock drives cleanup.** `sync` removes any file the previous lock lists and the source
  no longer produces, then any folder that leaves empty.

## Consequences

- **Gains:** a new file has one obvious folder; a move touches the map and nothing else;
  projects stop carrying fixtures; removed files leave projects on the next `sync`.
- **Costs:** one more path segment for hooks, loop and templates. A skill is no longer
  self-contained: copying one skill folder by hand misses `shared/`. Links in older decision
  records that name the old folders are stale as text; only link targets were updated.
- **Accepted risks:** a setup outside this repo that points at `user-hooks/outbound-gate.sh`
  breaks when this lands, and so does a personal instruction that names
  `skills/mr-work/scripts/plan-path.sh` or `worktree.sh`. Both must change in the same sitting
  as the pull.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the layout, fix names only | The six hard-coded path lists stay, and the next folder repeats the question of where it belongs |
| Move `skills/` and `agents/` under an `install/` folder | `claude plugin eval` finds them by their default names at the root, and every global link would change |
| Keep shared files in the skill that owns them | The owner is arbitrary once three skills use a file, and a skill cannot be renamed or removed without breaking the others |
| A `mr-shared` skill folder | It would show up as a skill with nothing to invoke |
| Change project destinations to match | Every onboarded project would need a migration for no gain to it |

## Implementation

- Moves: `bin/` → `tools/cli/`, `hooks/` → `project/hooks/`, `loop/` → `project/loop/`,
  `templates/` → `project/templates/`, `cloud/session-start.sh` →
  `project/cloud-session-start.sh`, `user-hooks/` → `user/hooks/`, `cloud/` → `user/cloud/`,
  `decisions/` → `docs/decisions/`.
  `project/templates/ticket-format.md` → `project/ticket-format.md` (it is synced, not copied
  by hand).
- To `shared/`: all of `mr-work`'s references and scripts, `mr-ticket`'s scripts, trackers and
  `creating.md`, `mr-investigate`'s references, `mr-review`'s `posting.md`, `eval.md` and
  `reviewer-lessons.md`, `mr-pr`'s `responding.md`, `mr-verify`'s `report.md`.
- `tools/cli/house-rules.test.mjs` covers the lock-driven cleanup, the test filter and the
  shared folder in both install modes.

## Revisit when

- A second kind of destination appears (another agent host with its own folder layout).
- `claude plugin eval` accepts custom skill and agent folders.
