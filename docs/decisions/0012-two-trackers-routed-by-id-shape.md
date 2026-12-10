---
id: 0012
title: A project may enable Linear and GitHub issues together, and the id's shape routes each call
issues: []
status: accepted
date: 2026-12-01
supersedes: []
superseded_by: []
related: ["HR-0009"]
areas: [tooling]
---

# HR-0012: A project may enable Linear and GitHub issues together, and the id's shape routes each call

> `docs/agent/ticket-loop.json` takes either `tracker` (one, as before) or `trackers` with a
> `default`. `.agents/loop/tracker.mjs` is the loop's single entry: `ABC-12` goes to
> `linear.mjs`, `#12` to `github.mjs`, `whoami` and `queue` ask both, and `create` goes to
> `--tracker`, else the parent's tracker, else `default`. An epic and everything under it live in
> one tracker. `graph` walks every level below an epic, so Epic → Story → Subtask works on both.

## Context

- HR-0009 configured each project for exactly one tracker. A project on Linear Free (250 active
  issues) wants to try GitHub issues before deciding, without stopping the loop on its Linear
  epics.
- The two id shapes cannot collide: `ABC-12` and `#12`, and as worktree names `ABC-12` and
  `gh-12`. Both adapters already take the same commands and print the same JSON.
- `graph` on a GitHub epic listed only direct sub-issues, and rank skips any issue with children,
  so subtasks under a story were never reached.

## Decision

- `trackers` is an object keyed by tracker (`linear` carries `team`); `default` names one of them.
  `tracker` alone still works and needs no migration.
- `config.id` matches either shape and `id.trackerOf(id)` names the tracker. States stay one set;
  GitHub maps them to labels as before.
- Skills call `tracker.mjs` instead of `<tracker>.mjs`. A parent or blocker in the other tracker
  is refused, so splits and debt tickets stay in their epic's tracker.
- `whoami` exit 3 means one tracker has no credentials: that tracker's calls use its MCP, the
  other's still go through the script.
- `graph` on an epic id walks sub-issues to every depth on both trackers; rank is unchanged and
  still lists parents as epics.

## Consequences

- **Gains:** a project can move between trackers one epic at a time; the loop reaches subtasks
  under stories.
- **Costs:** one more script between the skills and the adapters; a workspace queue mixes two
  numbering sequences, so ties break on the id string.
- **Accepted risks:** no cross-tracker blockers. Work that spans both waits on a person.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Mirror issues between the trackers | Two sources of truth, and a sync to keep alive for a trial |
| Switch the config per run | The queue and the deploy sync would see only half the work |

## Implementation

- `loop/tracker.mjs`, `loop/lib/route.mjs`, `loop/lib/tree.mjs`, `loop/lib/config.mjs`
- `skills/mr-ticket-loop`, `skills/mr-ticket-refine`, `skills/mr-ticket`, `skills/mr-pr`,
  `house-rules.md` (Tracker fact), `templates/ticket-loop.md`
