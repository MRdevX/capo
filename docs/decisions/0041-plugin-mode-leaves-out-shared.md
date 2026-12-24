---
id: 0041
title: In plugin mode, sync also leaves out shared/ and the .claude/shared link
issues: []
status: accepted
date: 2026-12-24
supersedes: [HR-0040]
superseded_by: []
related: [HR-0031, HR-0040]
areas: [tooling]
---

# HR-0041: In plugin mode, sync also leaves out shared/ and the .claude/shared link

> Supersedes only HR-0040's line on `shared/`. `sync --plugin` no longer copies `shared/` and
> removes the `.claude/shared` link it made. The rest of HR-0040 stands.

## Context

- HR-0040 kept `shared/` in plugin mode because the hooks and a project's own skills were thought
  to use it. They do not: `project/hooks/post-compact.sh` names it only in a comment, the loop and
  the cloud hook never read it, and the first projects switched had no skill that cites it.
- Several `shared/references/` files link into `skills/<name>/`. With the skills gone those links
  break, and a project that checks its agent files' links fails its gate.

## Decision

- Plugin mode drops `shared/` with the skills and agents. The lock-driven removal deletes the
  copies, and sync removes `.claude/shared` when it is the link sync made.
- A project skill that needs a shared reference links the public URL, as capo's own skills do for
  files outside what sync copies.

## Consequences

- **Gains:** no broken links in plugin-mode projects; fewer vendored files.
- **Costs:** a project skill that cited `.agents/shared` must switch to the URL.

## Implementation

- `tools/cli/lib/inventory.mjs`, `tools/cli/commands/sync.mjs`, `tools/cli/house-rules.test.mjs`
- `docs/reference.md`
