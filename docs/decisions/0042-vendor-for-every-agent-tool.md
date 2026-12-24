---
id: 0042
title: Vendor capo into every shared project and give Cursor its own agent copies
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0001, HR-0016, HR-0031, HR-0040]
areas: [tooling]
---

# HR-0042: Vendor capo into every shared project and give Cursor its own agent copies

> A project that colleagues, Cursor Cloud Agents or cloud sessions use vendors capo's skills and
> agents. Plugin mode (HR-0040) stays for projects only their owner works in. A vendored `sync`
> owns the whole layout: it links `.claude/skills` and `.cursor/skills` to `.agents/skills`, writes
> `.cursor/agents/<name>.md` as rendered copies, and sets `enabledPlugins["capo@capo"]` to `false`.
> `sync --vendor` leaves plugin mode.

## Context

- HR-0001's tool table says Cursor has no global skills folder, and HR-0016 says a plugin reaches
  only Claude Code. Neither is true any more.
  - Cursor reads skills from `.agents/skills/` and `.cursor/skills/` in the project, plus
    `.claude/skills/` for compatibility
    ([skills](https://docs.grok.com/build/agents-window/skills#skill-directories); cursor.com
    docs now redirect to docs.grok.com).
  - On the machine, Cursor also loads enabled Claude Code plugins. Its bundled
    `molten/dist/engine/plugins-loader.cjs` reads `~/.claude/plugins/installed_plugins.json`, the
    user's `enabledPlugins`, and each open project's `.claude/settings.json`. It skips a plugin
    that a project sets to `false`. This is not documented.
- That machine path stops at the owner's laptop:
  - Hosted Cursor Cloud Agents load only plugins installed on the Cursor account or team, and
    automations need skills committed to the repo
    ([plugins](https://docs.grok.com/build/agents-window/plugins#test-plugins-locally)).
  - Colleagues without Claude Code and capo get nothing.
- Cursor subagents come from `.cursor/agents/`, which Cloud Agents read too, and from
  `.claude/agents/`, for the open project only. Their frontmatter supports `name`, `description`,
  `model`, `readonly` and `is_background`
  ([subagents](https://docs.grok.com/build/agents-window/subagents#file-locations)). capo's
  `tools` and `disallowedTools` mean nothing there, so a read-only reviewer could edit files.
- Cursor's plugin loader refuses symlinked files, so links are no way to share agent files.
- With the user-level plugin on, a vendored project that does not set `capo@capo` to `false`
  loads every skill twice. That happens in Claude Code and, by the loader above, in Cursor. masir
  and r4zzle set it by hand.

## Decision

- **Which mode:** a project used by anyone or anything besides its owner's Claude Code vendors.
  That means colleagues, Cursor or Codex, Cursor Cloud Agents or automations, and Claude cloud
  sessions without the account plugin. Otherwise it may use plugin mode.
- **The settings switch:** a vendored `sync` sets `enabledPlugins["capo@capo"]` to `false` and
  keeps every other plugin and setting. Claude Code and Cursor both honour it.
- **Skill links:** `sync` links `.claude/skills` and `.cursor/skills` to `../.agents/skills`. It
  refuses a real folder in their place, as it does for every link.
- **Cursor agents:** `sync` writes `.cursor/agents/<name>.md` from each agent. The copy keeps
  `name` and `description` and adds `readonly: true` when `disallowedTools` names Edit or Write.
  It leaves out `tools`, `model` and `effort`. Copies are recorded in the lock by the hash of the
  rendered file, so the agent-tooling check covers them.
- **Leaving plugin mode:** `sync --vendor` drops `"skills": "plugin"` from the lock and vendors.
  `--plugin` and `--vendor` together are refused.
- **`status`** flags a vendored project without `capo@capo: false`, a missing or wrong skill
  link, and a stale Cursor agent copy.

## Consequences

- **Gains:**
  - One committed copy reaches local Cursor, Cursor Cloud Agents and automations, Codex
    (`.agents/skills`), colleagues and cloud sessions.
  - Read-only reviewers stay read-only in Cursor.
- **Costs:**
  - A vendored copy changes only when someone syncs, as HR-0040 measured. A scheduled sync that
    opens a PR in each project answers that; it is set up outside this repo.
  - Each project gains up to two links and nine files.
- **Accepted risks:**
  - Cursor may list a skill once per folder it finds it in (`.agents/skills`, plus both links);
    its docs do not say whether it merges them. If it does list duplicates, drop the
    `.cursor/skills` link.
  - Agent `model` and `effort` are lost in Cursor until its model IDs can be mapped.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Rely on Cursor loading the Claude plugin | Reaches only the owner's machine, through an undocumented path |
| A native Cursor plugin (`.cursor-plugin/` beside `.claude-plugin/`) | A team-wide Required install needs a Cursor Teams plan, and on the owner's machine it would load beside the Claude plugin. It is the upgrade path once there is a Teams plan |
| Link the skills into `~/.cursor/skills` with `install` | Reaches one machine, and Cloud Agents only with skill sync on, never automations |
| Symlink `.cursor/agents` to `.claude/agents` | Cursor refuses symlinked files and would ignore the tool limits |

## Implementation

- `tools/cli/lib/cursor-agent.mjs`, `tools/cli/lib/inventory.mjs`, `tools/cli/lib/fs.mjs`
- `tools/cli/commands/sync.mjs`, `tools/cli/commands/status.mjs`, `tools/cli/house-rules.mjs`
- `tools/cli/settings-plugin.mjs`, `tools/cli/install-map.mjs`
- `skills/onboard/SKILL.md`, `docs/reference.md`, `README.md`

## Revisit when

- Cursor documents loading Claude Code plugins in hosted Cloud Agents.
- The owner has a Cursor Teams plan (consider a native Cursor plugin).
- Cursor documents how it merges a skill found in more than one folder.
