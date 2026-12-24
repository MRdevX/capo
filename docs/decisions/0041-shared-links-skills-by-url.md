---
id: 0041
title: Shared files link a skill by its public URL, so they work in a project without skills
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0031, HR-0040]
areas: [tooling]
---

# HR-0041: Shared files link a skill by its public URL, so they work in a project without skills

> A file in `shared/` never links into `skills/` with a relative path; it links the public URL.
> `sync --plugin` keeps vendoring all of `shared/` (HR-0040), and its links then resolve in a
> project that has no capo skills. The structure lint enforces it.

## Context

- HR-0040 keeps `shared/` in plugin mode. The vendored rules link `shared/references/security.md`,
  which calls `shared/scripts/` and their `lib/`, so `shared/` cannot be cut down to a subset
  without tracking a chain of links and `source` lines.
- Three shared references linked into `skills/` with relative paths. In a plugin-mode project those
  targets are gone, and a project that checks its agent files' links failed its gate.

## Decision

- Links from `shared/` into `skills/` use `https://github.com/MRdevX/capo/blob/main/...`.
- The structure lint reports a relative link from `shared/` into `skills/`.

## Consequences

- **Gains:** `shared/` is self-contained in every install: plugin, global and vendored.
- **Costs:** those three links open the web copy instead of the local file.

## Implementation

- `shared/references/logs.md`, `shared/references/reviewer-lessons.md`, `shared/references/verify-report.md`
- `tools/lint/structure.mjs`, `tools/lint/structure.test.mjs`
