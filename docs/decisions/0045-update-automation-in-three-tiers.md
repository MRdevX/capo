---
id: 0045
title: A bot raises direct bumps, the maintenance pass fixes what it cannot, and every bot pull request is checked without a person's access
issues: []
status: proposed
date: 2026-12-25
supersedes: []
superseded_by: []
related: [HR-0023, HR-0043, HR-0044]
areas: [tooling, ci]
---

# HR-0045: A bot raises direct bumps, the maintenance pass fixes what it cannot, and every bot pull request is checked without a person's access

> Keeping dependencies current has three parts. An update bot (Dependabot or Renovate) raises
> direct version bumps under one set of conventions, shipped as a template. `/maintain`, run by a
> person, fixes what the bot cannot: advisories on transitive packages, majors and red bumps. A
> pull request a bot opens gets a check before it merges, and that check never runs with a
> person's access. No unattended agent and no scripted fixer opens fix pull requests.

## Context

Read across eight repositories on 2026-12-25:

- Bot pull requests merged unchecked in two of them. One skipped its whole gate for the bot, by
  design, to keep unread dependency code off a self-hosted runner. One asked for auto-merge with
  no required check, so twelve in a row merged 13 to 36 seconds after opening, three of them
  before a check that then failed.
- 52 advisories were open in three repositories, every one on a transitive package with a
  patched version. The bot had given up on them (`security_update_not_possible`).
- One maintenance pass closed all 52: 33 by an in-range lockfile update of the one package, 10 by
  bumping a direct dependency to the smallest release that brings the patched version, 9 by a
  narrowly scoped override.
- The package manager's own fixer was tried first on the largest backlog. `pnpm audit
  --fix=update` closed 22 of 31, bumped six unrelated direct dependencies, and added twelve
  release-age exclusions for versions that were months old. Its override mode writes unscoped
  overrides.
- Six update-bot configs had drifted: a cooldown of 2 or 7 days or none, different limits and
  commit prefixes, one deleted outright.

## Decision

- **The bot keeps direct bumps.** One template, `project/templates/dependabot.yml`, carries the
  conventions: nothing younger than 7 days (majors 30), minor and patch grouped, majors alone,
  two open pull requests, no rebase on every merge. A project keeps the entries for its
  ecosystems. `/onboard` installs it and `/maintain` reports a config that differs without a
  comment saying why.
- **`/maintain` fixes what the bot cannot,** started by a person: transitive advisories, majors,
  a bump whose gate is red. `maintenance.md` gains the order for a transitive fix: an in-range
  update of that one package, then a direct or parent bump, then a scoped override that names
  its advisory and when it can go.
- **A bot's pull request gets a check before it merges.** `/maintain` reads the last merged bot
  pull requests and reports any that merged with every check skipped or before the checks
  finished. Auto-merge is only for a branch that requires the check.
- **That check never runs with a person's access.** A bot's pull request runs on a hosted
  runner or in a container thrown away after the job, never on a self-hosted runner that runs as
  a person. This joins the security rules in `house-rules.md`.
- **No unattended fixer for now.** Neither an agent on a schedule nor a scripted
  `audit --fix` workflow opens fix pull requests.

## Consequences

- **Gains:** one place for the bot conventions; the two ways a bot pull request merged
  unchecked are now checks of the pass; the transitive backlog has a proven recipe.
- **Costs:** the pass is started by hand, so advisories wait until someone runs it. One more
  template to keep current. A project whose plan has no required checks holds the rule by habit.
- **Accepted risks:** a critical advisory on a transitive package sits open until the next
  pass. The bot's alert is the signal; `/alerts` is the quick look.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| An agent on a schedule runs `/maintain` and opens the pull requests | It puts changelog and advisory text, which anyone can write, next to a write token; the skill stops for a go twice by design; and the pass by hand took minutes per repository |
| A scheduled workflow runs the package manager's fixer | Measured above: it bumped unrelated dependencies, added needless release-age exclusions, and 19 of 52 fixes needed a choice it cannot make |
| Renovate in place of Dependabot | One shared preset would end the drift, but its vulnerability alerts cover direct dependencies only, so the backlog stays; a hosted app gets write access to private code |
| The bot's own auto-merge everywhere | Private repositories on a free plan have no required checks, so nothing would hold a red bump |
| Skip the gate for bot pull requests and reopen each by hand | The state found: seven merges in a row with no check |

## Implementation

- `project/templates/dependabot.yml`, `skills/onboard/SKILL.md` (step 4).
- `shared/references/maintenance.md`: three checks under "Automation and settings", and
  "A transitive advisory".
- `house-rules.md`, Security: the bot pull request rule.

## Revisit when

- Bot pull requests fail their check for reasons that need a code change more than twice a
  month in one repository: add an agent step that repairs them, with the agent in a job that
  holds no write token.
- The package manager's fixer learns to touch only the vulnerable package and to scope its
  overrides: try the scheduled workflow again.
- A pass finds a critical advisory that sat open for more than a week: schedule the survey
  half of `/maintain`, which only reads.
