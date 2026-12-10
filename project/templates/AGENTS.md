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
| Gate | `<command>` (<when it runs: pre-push, by hand>) |
| Issue reference | `Fixes #123`, one per line, at the end of the Overview |
| Extra PR sections | none |
| Endpoint sources | <paths, or none> |
| Slice layout | <where slices live per app> |
| Decision records | `docs/decisions/`, files named `NNNN-short-slug.md` |
| Stack doc | `docs/agent/stack.md` |
| Devices | none |
| Cleanup | none |
| Ticket loop | none |

## Apps and commands

<Table of apps or packages, then the handful of commands an agent needs: setup, dev, test, the
gate. Keep anything longer in `docs/agent/` and link it.>

## Guardrails

<Only what an agent would get wrong without being told: live identifiers that must not be
renamed, places secrets live, surprising coupling. Each with its reason.>
