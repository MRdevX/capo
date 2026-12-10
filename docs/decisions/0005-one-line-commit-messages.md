---
id: 0005
title: Commit messages are one conventional line with no body or attribution
issues: []
status: accepted
date: 2026-10-13
supersedes: []
superseded_by: []
related: [HR-0004]
areas: [tooling]
---

# HR-0005: Commit messages are one conventional line with no body or attribution

> Every commit message is a single conventional-commit title in plain, natural wording, such as
> `fix(api): stop duplicate reminder emails`. No body, no trailers, no agent attribution
> (`Co-Authored-By`, `Generated with …`). Anything longer belongs in the PR body (HR-0004) or a
> decision record.

## Context

Agent-written commits had grown multi-paragraph bodies that repeated the diff, plus
`Co-Authored-By` trailers. In one project, squash merges make the PR title the commit on `main`
(`docs/agent/releases.md`), and cocogitto reads only the title. Branch commit bodies are never
read after review, yet each one costs time to write and check. `git log --oneline` is how people
scan history, so the title is the only part that carries information.

## Decision

- One line: `type(scope): summary`, following Conventional Commits.
- The summary says what changed in words a teammate understands without the diff. No jargon
  stand-ins like "update logic" or "misc fixes".
- No body, no trailers, no agent attribution, no emoji.
- Explanation goes in the PR body, a decision record, or a test name.

## Consequences

- **Gains:** history reads cleanly in one line per change; nothing for agents to pad.
- **Costs:** the reasoning behind a single commit is no longer stored next to it in git.
- **Accepted risks:** a non-obvious change loses its why. Put the why in the PR body or a decision
  record, both of which link back from the squash commit.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Title plus optional body | Optional bodies became the default and repeated the diff |
| Keep `Co-Authored-By` for agent commits | Attribution is noise in history and differs per tool; the PR shows who wrote what |

## Implementation

- `house-rules.md` §7, `skills/house-review/SKILL.md`

## Revisit when

- A release-notes tool needs structured commit bodies.
