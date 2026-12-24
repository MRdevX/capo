---
id: 0044
title: A maintain skill runs the maintenance pass, and a maintainer agent makes each fix
issues: []
status: proposed
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0014, HR-0017, HR-0021, HR-0023]
areas: [tooling]
---

# HR-0044: A maintain skill runs the maintenance pass, and a maintainer agent makes each fix

> Keeping a repository current gets one skill and one agent. `/maintain` surveys outdated
> dependencies, advisories, secrets in the history, stale pins and update automation, groups
> them into fixes and stops for a go. `bobby` (maintainer) then makes one fix group in its own
> worktree and returns the proof; `furio` (security) reads that diff. `/alerts` keeps the triage
> of the host's alerts and hands its fixes to the same agent. Nothing here merges, dismisses an
> alert, rotates a secret, rewrites history or changes a repository setting.

## Context

- HR-0023 gave alert triage a skill. It decides fix, dismiss or needs a human for alerts the
  host already raised, and after a go the lead made every branch itself: each changelog, lockfile
  diff and gate log went through the lead's context, one group after another.
- Nothing covered what no alert names: dependencies that are only old, a runtime pin behind the
  LTS, actions pinned by tag, a secret in the history that the host's scanner has no pattern
  for, an ecosystem the update bot does not watch.
- `sec-scan.sh` reads only what a branch changed (HR-0014), so a lockfile nobody touched was
  never scanned locally.
- `furio` is read-only by design and is the independent reader of a diff. `christopher` is bound
  to one ticket and the loop's JSON return.

## Decision

- **`/maintain` leads and never edits.** Survey, group, decide, plan, stop for the go, then one
  group at a time per repository: worktree, `bobby`, check, `furio`, draft PR through `/pr`.
- **`bobby` is the only writer.** One fix group per run, on the mid-tier model with 150 turns
  (HR-0021: work that follows a brief). It commits and never pushes. Its return starts with
  `Outcome:` and carries five proofs: the version range read, the lockfile diff, the gate, the
  scan, the fixed version against each advisory.
- **`furio` stays read-only** and reads every fixed diff. The writer and the reader of a
  security fix are never the same agent.
- **The rules live in `shared/references/maintenance.md`:** the fix groups (`secret`,
  `security`, `code`, `routine`, `major`, `pin`, `automation`), which version to take, the
  proofs, the secret rules and the never list. `/alerts` step 4 points there.
- **Versions:** the smallest that does the job; nothing published in the last 7 days unless it
  is the patched version of an advisory; a major is always alone.
- **Secrets:** rotation first and by the owner; the branch removes the value from the working
  tree; history is not rewritten; a false positive is silenced by one fingerprint.
- **`sec-scan.sh --all`** scans every tracked lockfile and workflow and the git history.
- **The agent role `Maintainer`** joins the lint's role list.

## Consequences

- **Gains:** one command for the monthly upkeep; changelogs and gate logs stay out of the lead's
  context; every bump comes with the same five proofs; old dependencies and old leaks are found
  without waiting for an alert.
- **Costs:** 27 skills and 10 agents. `maintain` and `alerts` are neighbours, so two `pick-`
  evals hold them apart. One `furio` run on the session model per fix group.
- **Accepted risks:** the mid-tier model may misread a long changelog; the gate and the `rg` for
  each breaking API are the backstop, and a major that changes behaviour is handed to a person.
  The 7-day wait delays a wanted feature release by a week. One group at a time per repository
  is slow on a repository with many majors.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Let `furio` make the fixes | It would grade its own diff, and every `/review` and `/build` would start an agent that can write |
| A `maintain` mode for `christopher` | Its brief, steps and JSON return are a ticket's; the proofs of a bump are not in them, and its file is already the longest agent |
| Grow `alerts` to cover upgrades and sweeps | Its description triggers on alerts and CVEs; "upgrade our dependencies" has no alert in it, and its triage is useful alone |
| The lead makes every fix, as `alerts` did | The lead's context fills with changelogs and gate output, and nobody independent wrote the change it then reviews |
| Leave it to Dependabot or Renovate | They open the PR; they do not read the changelog against the code, group by fix, or find a leaked secret. The pass checks they are set up |
| Rewrite history to remove a leaked secret | Needs a force push, breaks every clone and leaves forks and caches; only rotation makes it safe |

## Implementation

- `skills/maintain/SKILL.md`, `agents/bobby.md`, `shared/references/maintenance.md`.
- `skills/alerts/SKILL.md` (steps 4 and 5), `shared/references/security.md`, `house-rules.md` §10.
- `shared/scripts/sec-scan.sh` (`--all`) with its test.
- `tools/lint/structure.mjs` (`AGENT_ROLES`), `README.md`, `docs/assets/crew/bobby.svg`.
- `evals/fires-maintain`, `evals/pick-maintain-not-alerts`, `evals/pick-alerts-not-maintain`.

## Revisit when

- The evals show `maintain` and `alerts` firing for the same prompt: merge them or sharpen both.
- `bobby` returns `needs a human` or `Incomplete` on most majors: move it to the session model
  or raise its turns.
- `furio` finds nothing on `routine` groups over two `retro` periods: run only the scan there.
- A project's gates do not share local resources: let its facts allow groups side by side.
