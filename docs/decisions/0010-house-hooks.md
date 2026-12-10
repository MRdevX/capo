---
id: 0010
title: Ship a Bash guard, format on edit, and post-compaction context as project hooks
issues: []
status: accepted
date: 2026-11-19
supersedes: []
superseded_by: []
related: ["HR-0001", "HR-0007"]
areas: [tooling]
---

# HR-0010: Ship a Bash guard, format on edit, and post-compaction context as project hooks

> `sync` vendors three scripts to `.agents/hooks/` and merges their entries into the project's
> `.claude/settings.json`: `guard-bash.sh` (PreToolUse on Bash) blocks force pushes, pushes to
> the default branch, `wrangler deploy`, remote D1 commands, `terraform apply/destroy`, `rm -rf`
> outside the project, and DROP/TRUNCATE on a non-local database, and runs `gitleaks git --staged`
> before `git commit` (blocking on a finding; skipped where gitleaks is missing); `format-on-edit.sh`
> (PostToolUse on Edit/Write) runs the project's Biome on the edited file; `post-compact.sh`
> (SessionStart on `compact`) prints the branch, ticket, gate, and changes. Hooks are
> project-level so they also run in cloud sessions.

## Context

- Sessions run in auto mode so the agent stops asking for routine commands. Auto mode decides
  with a classifier; a few actions must be blocked every time, not judged.
- User-level settings (`~/.claude/settings.json`) do not exist on cloud VMs, so a guard that
  lives only there misses every cloud session.
- Formatting was left to husky at commit time, so diffs mid-session were unformatted and agents
  spent turns running the formatter.
- After compaction the agent loses which ticket and gate it was on.

## Decision

- Hooks live in `hooks/` here, are vendored by `sync`, and are identified in settings by their
  `$CLAUDE_PROJECT_DIR/.agents/hooks/` path, so `sync` replaces its own entries and leaves the
  project's other hooks alone.
- The guard exits 2 with the reason on stderr. Deploys and destructive infrastructure commands
  go through CI or are run by the user.
- Format on edit never blocks and does nothing in a repo without Biome (Swift repos use
  `swift-format` when installed).
- `status` reports a project missing any of the three.

## Consequences

- **Gains:** one guard everywhere, local and cloud; formatted diffs; context survives `/compact`.
- **Costs:** every Bash call and edit runs a short script; the guard is pattern-based and can be
  bypassed by an unusual spelling.
- **Accepted risks:** a false positive blocks a legitimate command; the user runs it with `!`.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Permission `deny` rules only | Prefix matching misses `cd x && git push origin main` and `pnpm exec wrangler deploy`; user settings do not reach cloud sessions |
| A Stop hook running the typecheck | Adds tens of seconds to every turn in the largest project; the gate already runs before push |

## Implementation

- `hooks/guard-bash.sh`, `hooks/format-on-edit.sh`, `hooks/post-compact.sh`, `hooks/hooks.test.mjs`
- `bin/settings-hooks.mjs`, `bin/house-rules.mjs` (`sync`, `status`)

## Revisit when

- Claude Code ships a built-in equivalent of the guard that applies in cloud sessions.
- A project needs a formatter other than Biome or swift-format.
