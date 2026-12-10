---
id: 0004
title: "One pull request format: overview, before/after, breaking changes, endpoints, testing"
issues: []
status: accepted
date: 2026-10-13
supersedes: []
superseded_by: []
related: [HR-0001]
areas: [tooling]
---

# HR-0004: One pull request format

> PR bodies have these sections, in this order: **Overview** (one or two plain sentences),
> **What Changed** (a before/after table of behaviour), **Breaking Changes** and **Affected
> Endpoints** (only when there are any), **How to Test** (numbered steps, ending in the gate that
> ran). A project may add trailing sections in Project facts, such as a `References` section. The
> title is the conventional commit. No agent attribution, narration, or file lists. Skill
> `house-pr`.

## Context

Four consecutive PRs in one project each used a different shape: summaries with nested bullets,
file lists, checkbox test plans, trailing attribution. Another project had a four-section template with no place for
breaking changes or changed endpoints. Reviewers read the whole body to learn what behaviour
changed.

## Decision

- Title: the conventional commit for the whole change.
- Body: `Overview`, `What Changed` (`Area | Before | After`), `Breaking Changes` (optional),
  `Affected Endpoints` (`Method | Path | Change`, optional), `How to Test`, then any extra
  sections from Project facts.
- Issue references follow Project facts; by default `Fixes #123` lines at the end of Overview.
- No agent attribution, emoji, em dashes, self-review notes, or file-by-file lists.

## Consequences

- **Gains:** any PR reads the same way in about a minute; breaking and API changes are visible
  without the diff.
- **Costs:** authors write a before/after table even for small changes; a refactor writes one
  sentence instead.
- **Accepted risks:** an author leaves out a breaking change. `house-review` checks for it.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Free-form body | Inconsistent and slow to review |
| The other project's four sections unchanged | No breaking-changes or endpoints section |
| Checkbox test plan | Records what the author ticked, not steps a reviewer can repeat |

## Implementation

- `templates/pull_request_template.md`, `skills/house-pr/SKILL.md`, `skills/house-review/SKILL.md`

## Revisit when

- A release-notes generator needs structured fields from PR bodies.
- Reviewers keep asking for something the format leaves out.
