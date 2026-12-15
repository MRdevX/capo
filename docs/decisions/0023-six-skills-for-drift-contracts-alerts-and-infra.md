---
id: 0023
title: Six skills for facts drift, consumer contracts, security alerts, migrations, infrastructure and incidents
issues: []
status: accepted
date: 2026-12-15
supersedes: []
superseded_by: []
related: [HR-0011, HR-0014, HR-0018, HR-0020]
areas: [tooling]
---

# HR-0023: Six skills for facts drift, consumer contracts, security alerts, migrations, infrastructure and incidents

> Six jobs that were done by hand, or by a generic checklist that missed their specific risks, get
> a skill each: `facts-check`, `impact`, `alerts`, `migration-check`, `infra-review` and
> `incident`. Two of them ship a script with a test, because their core is a comparison a model
> should not redo by eye. All six read only, draft first, and write nothing outside the repo
> before the user says go.

## Context

Each skill answers a failure that happened:

| Failure | What was missing |
| --- | --- |
| A repo restructure moved the contract files. The facts and the contract check still named the old folder, the check compared two empty trees and reported OK | Nothing compared the facts with the repo, and the check did not treat "no contract files" as an error |
| A removed field and a renamed route broke a consumer and were found after the release | The check existed only inside one project, with its paths and names written into it |
| Dependency, code-scanning and secret alerts were worked through one by one, by hand, each sprint | No grouping by fix, no fixed proof that a bump is safe, no rule for what is never touched |
| A migration that locks a large table and a values change that replaced a resource passed review | The review checklist is about code; lock behaviour and plan output are not in it |
| Incident write-ups were rebuilt from memory days later, with times and counts nobody could source | The investigation ledger existed, and nothing turned it into a write-up |

## Decision

| Skill | Job | Does | Ships |
| --- | --- | --- | --- |
| `facts-check` | Setup | Finds paths, rule globs, commands and service-map rows the facts name that no longer exist; proposes the edit | `shared/scripts/facts-check.sh`, exit 0 clean, 1 stale, 2 nothing to check |
| `impact` | Review | Diffs the contract files the **Consumers** fact names, searches each consumer checkout, plans expand/contract on BLOCK | `skills/impact/scripts/contract-check.py`, `VERDICT: OK`, `WARN` or `BLOCK`, exit 3 when a contract path or consumer is missing |
| `alerts` | Debug | Groups open security alerts by fix, decides fix, dismiss or needs a human, proves a bump is safe | nothing |
| `migration-check` | Review | Reads the migrations in a diff for locks, online index builds, expand/contract, backfills, `down`, order, drift, deploy order | nothing |
| `infra-review` | Review | Reads Terraform, Helm, manifest and workflow changes and a plan for replace, access, exposure, secrets, availability, blast radius | nothing |
| `incident` | Debug | Turns the Investigation ledger and its evidence into a blameless write-up draft | nothing |

- **Not checked is never OK.** `contract-check.py` exits 3 on a missing contract path or consumer
  checkout, and `facts-check.sh` lists what it could not check beside what is stale.
- **Read-only until a go.** No skill dismisses an alert, applies a plan, runs a migration, edits a
  facts file or posts to a tracker on its own. Posting and filing go through `ticket`.
- **No personal data and no secrets in output.** Ids, counts, timestamps, releases, file paths and
  key names only.
- **`review` keeps its Contracts axis** and points at `impact` for the check; `onboard` offers a
  service map draft and ends with `facts-check`.

Why each is its own skill, not a mode of `review` or `debug`:

| Reason | Applies to |
| --- | --- |
| It is asked for on its own, in words that do not say "review" or "debug" ("does this break the app", "is this migration safe", "write the post-mortem"), and a description triggers on those words; a mode does not | all six |
| It runs when there is no diff or no problem to investigate | `facts-check`, `alerts`, `incident` |
| Its input is not what the parent reads: a plan output, a consumer checkout, an alert list, a ledger | `infra-review`, `impact`, `alerts`, `incident` |
| Its checklist would load into every review, though most diffs have no migration and no infrastructure change; `review` is already the longest skill | `migration-check`, `infra-review` |
| `debug` ends when the cause is confirmed; a write-up starts there and has a different reader | `incident` |

## Consequences

- **Gains:** a moved contract fails loudly; the same contract check works in any project from its
  facts; alert triage, migration and infrastructure review have a fixed table to be held against.
- **Costs:** 26 skills, so six more descriptions compete for a prompt. Each of the six has an
  eval case, so do eight older skills that had none, and three pairs of neighbours have a case
  that must fire exactly one.
- **Accepted risks:** both scripts match text. `facts-check.sh` can flag an example path, and
  `contract-check.py` can miss a caller that builds a name at run time, so each skill has a step
  that reads the hits before reporting them, and a WARN is never rounded down to OK.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Modes of `review` (`review migrations`, `review infra`, `review contracts`) | The mode word has to be known and typed; the checklists would sit in a file that is already near its size limit |
| A mode of `debug` for alerts and incidents | Neither is an evidence loop for one symptom; `debug`'s trigger words would pull in alert triage |
| Leave contract checks to each project's own skill | That is how the check came to hold one project's paths, and how it passed on an empty tree after a move |
| One "safety" skill with six sections | One description cannot trigger on six unrelated asks, and each run would load five sections it does not use |

## Implementation

- `skills/{facts-check,impact,alerts,migration-check,infra-review,incident}/SKILL.md`.
- `shared/scripts/facts-check.sh` with its test; `skills/impact/scripts/contract-check.py` with
  `--selftest`, wired into `npm run selftest`.
- `skills/review/SKILL.md` (Contracts axis), `skills/onboard/SKILL.md` (service map, final check).
- `evals/fires-*` for the six and for `plan`, `build`, `pr`, `ci`, `today`, `ticket`, `errors`,
  `refine`; `evals/pick-*` for three neighbour pairs.

## Revisit when

- The eval shows two of these skills firing for the same prompt, or one of them taking prompts
  from `review` or `debug`: merge the pair or sharpen the descriptions.
- `contract-check.py` needs a third parser for one project: move parsers behind a per-project
  option before the script outgrows its size limit.
- `facts-check.sh` reports more examples than drift in real repos: narrow what counts as a path.
- A skill here has not run in two `retro` periods: remove it.
