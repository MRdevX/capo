---
id: 0039
title: Publish the GitHub release for the version that lands on every merge
issues: []
status: accepted
date: 2026-12-24
supersedes: [HR-0024]
superseded_by: []
related: [HR-0031]
areas: [tooling]
---

# HR-0039: Publish the GitHub release for the version that lands on every merge

> A merge to `main` still runs the shared `version.yml` workflow: cocogitto makes one version
> commit, writes the changelog entry, tags it and rolls one draft GitHub release. `main.yml` then
> publishes that draft. The published release is the version that landed. Nobody edits a version
> or `CHANGELOG.md` by hand, and nobody publishes a release by hand.

## Context

- HR-0024 left publishing as a hand step: the merge rolled a draft, and a person published it
  when the versions were worth announcing. Plugin users who follow `main` already received every
  merge's version before that publish.
- `package.json` and `.claude-plugin/plugin.json` are at `3.8.8`. Tags `v3.8.1` through `v3.8.8`
  exist. The last published GitHub release is `v3.8.0`. `v3.8.8` is one rolling draft whose notes
  cover every merge since `v3.8.0`.
- The shared `version.yml` at the pin this repo uses (`v0.2.0`) always creates a draft. It has
  no input that publishes. It skips its own job when the head commit starts with
  `chore(version)`. Cocogitto writes that commit as `chore(version): vX.Y.Z [skip ci]`, so the
  version commit does not start `main.yml` again.
- Every merge already gets a version: `feat` is a minor, a breaking change a major, anything
  else a patch, including a docs-only merge. HR-0024 chose that so the draft always pointed at
  the tip of `main`.

## Decision

- Versioning stays as HR-0024 set it: `main.yml` calls the pinned shared `version.yml`,
  `cog.toml` writes both manifests, and every merge to `main` gets one version commit and one
  tag.
- After that workflow returns a tag, `main.yml` publishes the GitHub release for that tag. The
  release is not a draft.
- One published release per version that landed. A run whose version job produced no tag
  publishes nothing. A tag that is already published is left as it is.
- The version commit's `[skip ci]` and `chore(version)` subject keep that push from bumping or
  publishing a second time.
- `CHANGELOG.md` entries from 2.1.0 back stay as written. Newer ones are generated above the
  `- - -` line.

## Consequences

- **Gains:** a merge ships without a hand publish. The GitHub release list matches the versions
  on `main`.
- **Costs:** every merge, including a docs-only or test-only patch, becomes a published release.
  There is no unpublished draft left in which to rewrite the notes before they go public. The
  notes are GitHub's generated notes since the last published release.
- **Accepted risks:** tags `v3.8.1` through `v3.8.7` stay tags without their own published
  release. The first merge after this change publishes the new version; the shared workflow
  deletes the rolling `v3.8.8` draft and generates notes since `v3.8.0`. If the publish step
  fails after the draft exists, the version is tagged and the draft waits for a re-run of the
  same workflow.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the rolling draft and publish it by hand | That is the hand step this change removes. Eight versions sat unpublished after `v3.8.0` while `main` moved |
| Change the shared `version.yml` so it publishes | Capo pins that workflow by commit. The pin has no publish input, and other callers still ship by publishing a draft |
| Copy `version.yml` into this repo and drop the draft | A second copy of the bump, tag and notes logic the shared workflow already runs |
| Publish only `feat` and breaking merges | The version scheme already patches every merge, and plugin users on `main` already take that version. Skipping the patch would leave a tagged version with no release |

## Implementation

- `.github/workflows/main.yml` calls the shared `version.yml`, then publishes `needs.version.outputs.tag`
- `CONTRIBUTING.md` describes the published release
- HR-0024 is superseded. Its versioning and changelog rules are restated here

## Revisit when

- The shared `version.yml` grows a publish input: drop the extra job and pass that input.
- A merge should land on `main` without a new published version: change the version scheme
  first, then this publish step.
- A published release needs notes a person writes: add that edit before the publish step, or
  bring the draft back.
