---
id: 0003
title: Organise by vertical slice, with tactical DDD inside each slice
issues: []
status: accepted
date: 2026-10-13
supersedes: []
superseded_by: []
related: [HR-0001]
areas: [tooling]
---

# HR-0003: Organise by vertical slice, with tactical DDD inside each slice

> Code is grouped by domain or feature first and by layer second. Inside a slice: pure domain
> rules, one use case per command or query, ports owned by the application, adapters in
> infrastructure, wiring in composition, validation only at the boundary. Slices meet only
> through a public entry or a shared package. Each project names its slice paths in Project
> facts and records its own migration plan. Touched code is cleaned up as you go, in its own
> commit.

## Context

Both projects already used tactical DDD in their APIs, but with layers on the outside
(`domain/`, `application/`, `infrastructure/`) and domains inside each layer. One feature
touched five or six top-level folders. In the web apps, one kept 48 composables in one flat
folder, while the other already used `features/<feature>`.

"Minimal diffs, no drive-by refactors" in the first stopped anyone from improving old code on the
way through, so new code copied old patterns.

## Decision

- New code goes into the slice of the domain or feature it serves, using the layers in
  `house-rules.md` §1.
- A slice uses another only through its public entry (`index.ts` or the framework equivalent)
  or a shared package. Code moves to a shared package only when a second real consumer exists.
- Each project's `AGENTS.md` → Project facts names the slice layout per app. A project with
  existing layer-first code records, in its own decision record, whether and how it migrates.
- Boy-scout rule: code a change touches is left matching the house rules, in its own commit in
  the same PR.

## Consequences

- **Gains:** one place to look per feature; new code lands somewhere predictable; cleanup is
  continuous rather than a rare big refactor.
- **Costs:** PRs touching old code carry a cleanup commit; layer-first projects carry two
  layouts during migration.
- **Accepted risks:** a cleanup commit hides a behaviour change. `house-review` checks for it;
  revert that commit alone if it slips through.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Layer-first everywhere | Spreads one feature over many top-level folders |
| Prescribe one folder layout for every stack | Frameworks have their own conventions (Nuxt layers, Next.js routes, Flutter features); the project picks per app |
| Keep "no drive-by refactors" | Old code never improves, and new code copies it |

## Implementation

- `house-rules.md` §1 and §6
- Skills `house-cleanup`, `house-review`

## Revisit when

- Two slices keep importing each other's internals: merge them or extract the shared part.
- A project finds slice-first costs more than it saves for a given app; record that in the
  project.
