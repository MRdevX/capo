---
id: 0024
title: Versions, the changelog and the draft release come from conventional commits on every merge
issues: []
status: superseded
date: 2026-12-16
supersedes: []
superseded_by: [HR-0039]
related: []
areas: [tooling]
---

# HR-0024: Versions, the changelog and the draft release come from conventional commits on every merge

> A merge to `main` runs the shared `version.yml` workflow: cocogitto makes one version commit,
> writes the changelog entry, tags it and rolls one draft GitHub release. Publishing the draft is
> the release. Nobody edits a version or `CHANGELOG.md` by hand.

## Context

A release was a hand-made pull request: bump `package.json` and `.claude-plugin/plugin.json`,
write the changelog, merge, tag, create the GitHub release. Five steps that had to agree, done
from memory. The other projects that use these rules already version with cocogitto and ship by
publishing a draft, each with its own copy of the workflow.

## Decision

- `main.yml` calls `MRdevX/workflows/.github/workflows/version.yml`, pinned by commit. `ci.yml`
  calls that repo's `check.yml`.
- `cog.toml` sets the tag prefix `v` and two pre-bump hooks that write the version into
  `package.json` and `.claude-plugin/plugin.json`.
- `feat` bumps the minor, a breaking change the major. A merge with neither still gets a patch,
  so the draft always points at the tip of `main`.
- `CHANGELOG.md` entries from 2.1.0 back stay as written. Newer ones are generated above the
  `- - -` line.

## Consequences

- A commit subject is now release-note text. The one-line conventional subject the rules already
  ask for is enough.
- Plugin users who follow `main` get a new version on every merge, before the draft is published.
  The published release marks the versions worth announcing.
- The hand-written, grouped changelog entries stop. A summary worth writing goes in the draft's
  notes before it is published.
