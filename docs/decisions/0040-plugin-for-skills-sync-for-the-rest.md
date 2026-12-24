---
id: 0040
title: A project can take capo's skills from the plugin and only the rules, hooks and loop from sync
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0001, HR-0007, HR-0016, HR-0031]
areas: [tooling]
---

# HR-0040: A project can take capo's skills from the plugin and only the rules, hooks and loop from sync

> `sync --plugin` vendors everything except capo's skills and subagents, removes the ones an
> earlier sync copied, and enables `capo@capo` (with its marketplace) in `.claude/settings.json`.
> The choice is kept in the lock as `"skills": "plugin"`, so a plain `sync` stays in it. `status`
> reports a project that enables the plugin beside vendored skills, and one synced for the plugin
> that does not enable it. Vendoring the skills stays the default.

## Context

- A vendored copy only changes when someone runs `sync`. Across one owner's six projects the
  copies were 3 to 111 files behind the source, while the plugin updates itself from the
  marketplace.
- Enabling the plugin beside a vendored copy loads every skill twice (HR-0031), so projects that
  vendored turned the plugin off by hand and kept the stale copy.
- What the plugin will not ship (HR-0031) is the part a project still needs vendored: the rules,
  the hooks and deny rules, the ticket loop and the cloud session hook.
- Cloud sessions do not add marketplaces a repository declares under `extraKnownMarketplaces`:
  that needs the workspace trust dialog, which they do not show
  ([cloud environments](https://code.claude.com/docs/en/cloud-environments.md),
  [plugin loading](https://code.claude.com/docs/en/plugins/loading.md)). A plugin reaches a cloud
  session when it is added to the claude.ai account
  ([install](https://code.claude.com/docs/en/plugins/install.md#install-a-plugin)).

## Decision

- **`sync --plugin`** drops `skills/` and `agents/` from what it copies. The lock-driven removal
  deletes the copies an earlier sync wrote; a project's own skills in `.agents/skills` are not in
  the lock and stay. `shared/` is still vendored: the hooks and the project's own skills use it.
- **Settings:** it adds `extraKnownMarketplaces.capo` and sets `enabledPlugins["capo@capo"]` to
  `true`, keeping every other plugin and setting.
- **Persistent:** the lock records `"skills": "plugin"`. To go back, delete that key and sync.
- **`status`** flags "loads twice" and "synced for the plugin but not enabled".
- **Cloud:** a plugin-mode project's cloud sessions get the skills only if the owner adds capo to
  their claude.ai account. `onboard` says so.

## Consequences

- **Gains:** skills follow every release with no sync or PR; one copy per session.
- **Costs:** skill names gain the `capo:` prefix in those projects; cloud sessions depend on the
  account-level plugin; colleagues get the skills after they trust the folder.
- **Accepted risks:** a claude.ai-synced plugin and the marketplace install share a name; a machine
  should keep one of them, or every skill loads twice.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep vendoring and run sync from a schedule | Updates still arrive as one PR per project per release |
| Plugin and vendored copy together | Every skill loads twice |
| Make plugin mode the default | Projects whose cloud sessions or colleagues have no plugin would lose the skills on their next sync |

## Implementation

- `tools/cli/commands/sync.mjs`, `tools/cli/commands/status.mjs`, `tools/cli/lib/inventory.mjs`,
  `tools/cli/settings-plugin.mjs`, `tools/cli/install-map.mjs`, `tools/cli/house-rules.mjs`
- `skills/onboard/SKILL.md`, `docs/reference.md`, `README.md`

## Revisit when

- Cloud sessions add marketplaces a repository declares.
- The plugin can ship hooks a project opts into, so nothing would need vendoring.
