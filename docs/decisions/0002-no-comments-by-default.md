---
id: 0002
title: Code carries no comments by default
issues: []
status: accepted
date: 2026-10-13
supersedes: []
superseded_by: []
related: [HR-0001]
areas: [tooling]
---

# HR-0002: Code carries no comments by default

> New code ships without comments. A comment survives only when it records something the code
> cannot: an outside constraint, a rejected obvious approach, deliberate ordering, or an
> intentionally disabled value. Existing comments that fail this bar are removed when the code
> around them is touched. Skill `house-comments`.

## Context

One project removed about 2,100 comment lines in one PR. A second had about
2,200 comment lines across about 230 TypeScript files before its sweep. In both, most comments
restated a name, narrated the next line, or described an older version of the code. Agents had
added them, and humans had stripped them by hand more than once.

A comment is not checked by the compiler or tests, so it drifts from the code, and a wrong
comment costs more than a missing one.

## Decision

- New code has no comments outside the four bar categories in `house-rules.md` §3.
- Doc blocks follow the same bar. Tool directives, OpenAPI and Zod descriptions, and
  `TODO(<issue>)` are not comments and stay.
- Knowledge a removed comment carried moves to a better name, a test name, a decision record,
  or a docs page.
- Comment removal goes in its own commit, never mixed with behaviour.

## Consequences

- **Gains:** less to read and nothing stale to mislead; names and tests carry intent; reviewers
  flag any added comment by default.
- **Costs:** some context a newcomer found handy is gone.
- **Accepted risks:** a removed comment held a real constraint. Restore it as a bar-passing
  comment or a decision record when that surfaces.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Doc comments on every export | Mostly restate names; drifted fastest in both repos |
| A lint rule | No linter tells a needed comment from narration; the bar needs judgement |
| Only bar new code, leave old comments | Old comments teach agents to write more, which already happened twice |

## Implementation

- `house-rules.md` §3, `skills/house-comments/SKILL.md`

## Revisit when

- A tool can reliably tell constraint comments from narration and enforce the bar in CI.
- New contributors repeatedly lose real time to context that was removed.
