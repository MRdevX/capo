---
id: 0013
title: File names carry their subject and role, and legacy files are renamed only when a task touches them
issues: []
status: accepted
date: 2026-12-03
supersedes: []
superseded_by: []
related: [HR-0003]
areas: [tooling]
---

# HR-0013: File names carry their subject and role, and legacy files are renamed only when a task touches them

> A file is named `<subject>.<role>.<ext>` (`create-order.command.ts`, `order.repository.ts`),
> with plain names in the domain. `utils`, `helpers`, `common`, `misc` and a bare `app` are
> banned; `types` and `constants` take a subject; `index` is only a public entry. Tests are
> named after the file they cover. 400 lines is a soft limit. Existing files are renamed only
> when a task touches them, in their own cleanup commit, and a project's structure check keeps
> a legacy allowlist that only shrinks. Each project lists its roles and check in the
> **Code structure** fact.

## Context

HR-0003 settled the folders (vertical slices, layers inside) but never the names of the files
inside them. In one project, 940 of 2,892 source files broke at least one of these
rules: layer files with no role in the name, a 23-table `app.ts`, ports named three different
ways, and tests named after a behaviour rather than a file. Renaming everything at once would
be unreviewable and would conflict with every open branch.

## Decision

- `house-rules.md` §1 sets the naming rules, §6 the touch-it-fix-it rollout, and §9 the
  optional **Code structure** fact.
- Roles, folders and exceptions are project facts, because frameworks differ. Nuxt, Next.js and
  Swift keep their own file conventions.
- Renames go in a `refactor` commit separate from behaviour changes, about 15 files per PR.
- A structure check, where a project has one, fails on new violations and on fixed entries
  left in its allowlist. The allowlist only shrinks.

## Consequences

- **Gains:** a file's name says what it is; you can glob by role; and drift stops without a
  big-bang PR.
- **Costs:** feature PRs carry a refactor commit for a while, and imports churn in the
  touched files.
- **Accepted risks:** slices read half-renamed during the transition. If that gets confusing,
  finish the slice in a dedicated cleanup PR.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| One repo-wide rename | Unreviewable, and it conflicts with every open branch |
| The role as the last kebab word (`order-repository.ts`) | Can't be globbed reliably, and it drifts |
| A role list in `house-rules.md` | Roles depend on the stack; a fact keeps the rule generic |

## Implementation

- `house-rules.md` §1, §6 and §9; `skills/mr-cleanup/SKILL.md` §3

## Revisit when

- A project's allowlist stops shrinking for a quarter.
- A framework's own convention conflicts with the role suffix in a way the fact can't express.
