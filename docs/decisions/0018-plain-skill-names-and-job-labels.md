---
id: 0018
title: Typed skills get the plain word for their job, and every description starts with a job label
issues: []
status: accepted
date: 2026-12-11
supersedes: [HR-0017]
superseded_by: []
related: [HR-0015, HR-0016]
areas: [tooling]
---

# HR-0018: Typed skills get the plain word for their job, and every description starts with a job label

> Seven skills trade their crew word for the plain one: `fetch` → `ticket`, `scout` → `plan`,
> `probe` → `debug`, `vet` → `review`, `deliver` → `pr`, `rescue` → `ci`, `roundup` → `today`.
> Every skill and agent description starts with a job label (`Review: ...`,
> `Security review: ...`), and an agent is shown with its role wherever it is named
> (`paulie (skeptic)`). Agents keep their crew names. `install` and `sync` remove the seven old
> names. This supersedes only the skill-name map of HR-0017; its agent names and its
> "clarity first" rule stand.

## Context

- HR-0017 set the test: a skill name stays only if someone who has never seen the plugin
  could guess the job from it. One day of use showed seven names fail it. Their owner could
  not recall which one reviews, which one plans and which one debugs.
- Two of them also broke HR-0017's own rule against words that mean something else to a
  developer: `fetch` reads as `git fetch` (and the skill also comments on and files tickets),
  `probe` as a health probe.
- HR-0017 ruled out `plan` and `review` because a vendored or global install has no namespace
  and a built-in command of the same name wins there. The plugin is now the main install
  (HR-0016), and there every skill is typed as `/capo:<name>`, so nothing collides.
- Agent names were never the problem; seeing `melfi` in a result table with no role beside it
  was. The same holds for the slash menu, which shows a name and the start of its
  description.

## Decision

- **The seven renames** in the summary box. The other 13 skills keep their names. The typed
  set is now `today`, `ticket`, `handle`, `plan`, `build`, `review`, `pr`, `ci`, `debug`,
  `verify`, `autopilot`.
- **A built-in's name is allowed** when it is the plain word for the job. HR-0017's other
  rules stand: no word that means something else to a developer, and no two typed commands
  share a meaning.
- **Every description starts with `<Label>: `.** Skills use one of: Day, Ticket, Plan, Build,
  Review, PR, CI, Debug, Verify, Queue, Setup. Agents use their role: Standards review, Spec
  review, Security review, Skeptic, Evidence, Implementer, Ticket refiner, Ticket sizer. The
  structure lint checks the label against these lists, and the README index shows it as a
  Job column.
- **An agent is printed with its role** in the table a skill shows after subagents ran:
  `silvio (standards)`, `melfi (spec)`, `furio (security)`, `paulie (skeptic)`,
  `harris (evidence)`.
- **The old names are removed by name.** `legacyNames` in `tools/cli/install-map.mjs` lists
  the seven. `install` removes a link with one of these names when it points into this repo;
  `sync` removes a vendored folder with one of these names only when the project's lock file
  lists files under it, so a project's own skill called `fetch` is left alone.

## Consequences

- **Gains:** the commands typed every day are the word one would guess; the slash menu, the
  README index and the result tables all say what a name is for.
- **Costs:** the second rename in two days. Every project that vendors the skills gets
  another sync PR, plugin users relearn seven commands (the README keeps an old → new table),
  and the version goes to 2.0.0. A label is one more thing a new skill has to get right.
- **Accepted risks:** in a vendored or global install a bare `/plan`, `/review` or `/debug`
  can be shadowed by a built-in command. The skill still fires from plain words ("plan
  ABC-123", "review PR 412"), and the plugin form always works. If that proves too awkward in
  a vendored project, that project installs the plugin instead.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep the names, add only labels and the grouped README | The label helps reading, not typing: `/capo:vet` still has to be recalled |
| Longer names that avoid built-ins (`plan-ticket`, `review-change`, `investigate`, `fix-ci`) | Safe everywhere, but longer to type and no clearer than the plain word; the collision only exists outside the plugin |
| Family prefixes (`ticket-plan`, `pr-review`, `prod-debug`) | Groups well in autocomplete, but renames all 20 and makes every command two words |
| Rename the agents to roles as well | The crew names are liked and never typed; the role beside the name solves the recall problem |

## Implementation

- `skills/{ticket,plan,debug,review,pr,ci,today}/`, references rewritten across `skills/`,
  `agents/`, `shared/`, `project/`, `evals/`
- `tools/cli/install-map.mjs` (`legacyNames`), `tools/cli/house-rules.mjs` (`pruneSkillLinks`;
  `sync` already removes what the lock file lists)
- `tools/cli/index.mjs` (Job column), `tools/lint/structure.mjs` (label rule),
  `docs/conventions.md`
- `shared/references/output.md` (role beside the agent name), `README.md`

## Revisit when

- A built-in shadows one of these names inside the plugin namespace as well.
- A new skill fits none of the job labels: add a label here rather than stretch one.
