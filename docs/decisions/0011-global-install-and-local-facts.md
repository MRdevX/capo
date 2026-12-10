---
id: 0011
title: Install every skill globally where projects cannot vendor them, and keep owner details in local facts
issues: []
status: accepted
date: 2026-11-28
supersedes: []
superseded_by: []
related: ["HR-0001", "HR-0008"]
areas: [tooling]
---

# HR-0011: Install every skill globally where projects cannot vendor them, and keep owner details in local facts

> `install --global` links every `mr-*` skill and subagent into `~/.claude`, for a machine whose
> projects belong to someone else and cannot take a vendored copy. That owner's tracker, error
> tracker, logs, environments and consumers are Project facts in untracked `CLAUDE.local.md`
> files or a parent-folder `CLAUDE.md`, never skill text. Install only prunes links that point
> into this checkout.

## Context

- HR-0008 links only `mr-onboard-project` globally and relies on each project's vendored copy.
  An employer's repos cannot take a vendored copy or an agent-specific `AGENTS.md` table, so on
  that machine the skills were kept as a separate, drifting copy full of the employer's details.
- That copy grew features this repo lacks (evidence-backed review, skeptic and spec subagents,
  a lead skill), and the two could not be merged without moving the employer's details here.
- `install` pruned every `mr-*` link in `~/.claude/skills`, including ones that point at a
  private repo.

## Decision

- `install --global` links all `mr-*` skills into `~/.claude/skills` and `~/.agents/skills`, and
  all `agents/mr-*.md` into `~/.claude/agents`. Plain `install` is unchanged.
- `install` prunes a link only when it points into this checkout or is dangling.
- `house-rules.md` §9 gains optional facts (tracker, error tracker, logs, environments,
  consumers, worktrees) and allows them in `CLAUDE.local.md` or a parent-folder `CLAUDE.md`.
- Skill text stays generic: no employer, client, product, host, ticket or person names.
  Machines that hold such details guard commits and pushes to this repo with a local denylist
  and secret scan in untracked git hooks; the denylist itself never enters this repo.

## Consequences

- **Gains:** one skill set for every machine; improvements made at work reach personal projects
  and back; private skills linked from another repo survive `install`.
- **Costs:** skills must phrase owner specifics as "the `<fact>` Project fact"; facts tables
  grow; a machine-local guard to maintain.
- **Accepted risks:** on a `--global` machine a project that also vendors the skills lists them
  twice; `status` already reports that as drift.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep a separate skill copy per employer | The copies drift, and improvements never come back |
| A denylist checked into this repo | It would publish the very names it guards |
| Vendor into the employer's repos | Changes repos the owner of this repo does not own |

## Implementation

- `bin/house-rules.mjs` (`install --global`, `linksIntoSource`), `bin/install.test.mjs`
- `house-rules.md` §9, `README.md`

## Revisit when

- A second person installs these skills globally.
