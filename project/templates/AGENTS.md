# <project> — agent guide

<One or two sentences: what the product is and who uses it.>

## House rules

Every change follows the house rules. Full text, shared across all projects:

@.agents/house-rules.md

The rules and capo's skills are vendored from `github.com/MRdevX/capo`. Never edit the
copy: change the house-rules repo, then run the sync script and commit the result.

## Project facts

| Fact | Value |
| ---- | ----- |
| Gate | `<command>` (<when it runs: on the PR, pre-push, by hand>) |
| Issue reference | `Fixes #123`, one per line, at the end of the Overview |
| Extra PR sections | none |
| Endpoint sources | <paths, or none> |
| Slice layout | <where slices live per app> |
| Decision records | `docs/decisions/`, files named `NNNN-short-slug.md` |
| Stack doc | `docs/agent/stack.md` |
| Devices | none |
| Cleanup | none |
| Ticket loop | none |

Optional facts. Delete the rows the project does not use:

| Fact | Value |
| ---- | ----- |
| Tracker | <`linear` team `ABC`, `github` issues, or `jira` site, cloudId and project; or none> |
| Error tracker | <`sentry` org `<slug>`, or none> |
| Logs | <provider and query, or none> |
| Environments | <name, URL, how to tell what is live; mark the read-only ones> |
| Service map | <file with one row per service: where it runs, its logs, its error tracker; or none> |
| Consumers | <apps and repos that call this one, and the contract files; or none> |
| Worktrees | `git worktree` |
| Review evals | none |
| Code structure | <naming guide and the check that enforces it, or none> |
| Guarantees | <the guides that carry guarantee tables, e.g. `docs/guides/*.md`; or none> |
| Security | <how entry points are guarded, which helpers mask data, where secrets come from> |
| Security scan | none |
| Data protection | <who signs off new data about people, and how to ask; or none> |

## Apps and commands

<Table of apps or packages, then the handful of commands an agent needs: setup, dev, test, the
gate. Keep anything longer in `docs/agent/` and link it.>

## Guardrails

<Only what an agent would get wrong without being told: live identifiers that must not be
renamed, places secrets live, surprising coupling. Each with its reason.>
