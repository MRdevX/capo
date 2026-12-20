---
id: 0028
title: Run the CLI from tools/cli, with no top-level bin folder, so claude.ai and Cowork can install the plugin
issues: []
status: proposed
date: 2026-12-20
supersedes: [HR-0015]  # the one-entry-point bullet only; the layout, the map and frozen project destinations stand
superseded_by: []
related: [HR-0016, HR-0024]
areas: [tooling]
---

# HR-0028: Run the CLI from tools/cli, with no top-level bin folder, so claude.ai and Cowork can install the plugin

> The `bin/` folder is removed. The CLI runs as `node tools/cli/house-rules.mjs`, the npm `bin`
> entry points there, and the wrapper template tries that path first and `bin/` second. Wrappers
> already copied into projects call `bin/house-rules.mjs`; `sync` cannot fix them because they are
> copied by hand, so they break on their next pull until edited, and `status` names each one. This
> supersedes only HR-0015's "one entry point" bullet, and ends its "no project has to migrate"
> promise for the wrapper; the layout, the map and the frozen project destinations stand.

## Context

- The plugin root is the repo root (`.claude-plugin/marketplace.json`, `"source": "./"`). Files in
  a plugin's `bin/` are put on the Bash tool's PATH, and "claude.ai and Cowork don't install a
  plugin that has this directory"
  ([plugins reference, Standard layout](https://code.claude.com/docs/en/plugins-reference#standard-layout)).
  Organization sync rejects such a plugin with "Plugin contains a top-level bin/ directory"
  ([org sync](https://claude.com/docs/plugins/org-sync#keep-executables-out-of-the-top-level-bin-directory)).
- Organization sync also needs the marketplace repo to be private or internal
  ([org sync, plugin sources](https://claude.com/docs/plugins/org-sync#plugin-sources-that-organization-sync-accepts)).
  `MRdevX/capo` is public, so an organization lists capo from a private marketplace of its own;
  today the `bin/` folder blocks even that.
- The same rule puts `house-rules.mjs` on the PATH of every plugin user, who never asked for it.
- `bin/house-rules.mjs` is one import of `tools/cli/house-rules.mjs`, which already has the shebang
  and mode 755. HR-0015 kept it "because project wrappers and install scripts call that path".
- Callers: `package.json` `bin`, `project/templates/house-rules-wrapper.mjs` (copied by hand at
  onboarding, not listed in `install-map.mjs`; it pulls `~/.house-rules` and runs
  `bin/house-rules.mjs`), the `onboard` skill, `docs/reference.md`, `AGENTS.md`, `CONTRIBUTING.md`
  and the CLI tests.

## Decision

- **Entry point.** `tools/cli/house-rules.mjs`. `bin/` is deleted. `package.json` `bin` maps
  `house-rules` to it, so npm installs keep the same command name.
- **Wrapper.** The template runs `tools/cli/house-rules.mjs` when the checkout has it and
  `bin/house-rules.mjs` otherwise, so it also works against an old pinned checkout.
- **Detection.** `status` reports a project whose `scripts/house-rules.mjs` still names
  `bin/house-rules.mjs`, with the one-line fix.
- **Breaking change.** The commit subject is `feat(cli)!: ...`, and so is the PR title in case it is
  squash-merged, so HR-0024's release flow bumps the major version. The fix (re-copy the template, or
  change `bin/house-rules.mjs` to `tools/cli/house-rules.mjs` in it) goes in the draft release's
  notes before it is published.
- **Guarded.** The structure lint fails on a top-level `bin/`, so it does not come back.

## Consequences

- **Gains:** an organization can list capo in its private marketplace and sync it through claude.ai,
  and Cowork can install it; plugin users get no unexpected command on their PATH.
- **Costs:** every project with an old wrapper breaks on its next `house-rules:sync` until a one-line
  edit, which HR-0015 had promised would never be needed; a major version for a path change.
- **Accepted risks:** an install script outside this repo that calls `bin/house-rules.mjs` breaks the
  same way; the release notes are its only notice.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep `bin/` | capo stays out of organization sync and Cowork, and keeps adding a command to every user's PATH |
| Publish the plugin from a subfolder (`"source": "./plugin"`) | Skills, agents and `shared/` would need copying or links into it; plugins are copied to a cache, so links and a build step become the new problem, and every relative link moves |
| Keep a `bin/` stub for one release | The stub is the directory claude.ai refuses, so the release that keeps it fixes nothing |

## Implementation

- Delete `bin/house-rules.mjs`; `package.json`; `project/templates/house-rules-wrapper.mjs`
- `tools/cli/house-rules.mjs` (`status`), `tools/cli/house-rules.test.mjs`, `tools/lint/structure.mjs`
- `skills/onboard/SKILL.md`, `docs/reference.md`, `AGENTS.md`, `CONTRIBUTING.md`

## Revisit when

- claude.ai and Cowork accept plugins with a `bin/` folder.
- Plugin manifests gain a way to leave a folder out of what is installed.
