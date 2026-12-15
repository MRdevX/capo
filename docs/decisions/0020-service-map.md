---
id: 0020
title: A Service map fact says where each service runs and where to look for it
issues: []
status: accepted
date: 2026-12-15
supersedes: []
superseded_by: []
related: [HR-0011]
areas: [tooling]
---

# HR-0020: A Service map fact says where each service runs and where to look for it

> A project whose services do not all share one cluster, log source or error tracker names a
> **Service map** in its Project facts: a Markdown file with one row per service. `debug`,
> `verify`, `today` and the evidence agent resolve a service to its row before the first query
> (`shared/scripts/facts-route.sh`), and report what they could not see as not checked.

## Context

- The **Logs** and **Error tracker** facts each hold one answer. A product with a second cluster,
  a second cloud that forwards its logs under another log name, or a self-hosted tracker for a few
  services has several.
- The failure is silent. A query against the wrong source returns nothing, and "nothing found"
  was reported as "no errors". The same happened for an environment that exports no logs at all.
- The knowledge existed, but as prose spread over a fact row and a reference, so each run had to
  rediscover it and sometimes did not.

## Decision

- **One optional fact, `Service map`,** pointing at a file. The file has one table whose first
  column is `Service`; further columns are the project's (source path, where it runs, logs,
  errors, live version). Tables whose first column is `Key` hold values rows share.
- **`facts-route.sh <service or path>`** prints the matching row and the key rows it names. A
  path matches the row with the longest source path it lies under. Exit 1 means no row, exit 2
  no map.
- **Skills resolve before they query,** pass the row to each evidence agent, and let the row beat
  the general Logs and Error tracker facts.
- **Not seen is not clean.** No export, an unreachable instance, a window past retention and a
  service without a row are reported as not checked.
- A project without the fact behaves as before.

## Consequences

- **Gains:** the first query goes to the right place, and a report says what it covered.
- **Costs:** one more file a project has to keep true; a wrong row misleads with authority.
- **Accepted risks:** the script reads a Markdown table, so an unusual table shape (a `|` inside
  a cell) is not parsed. The table is small and written by hand, so that is left alone.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Longer Logs and Error tracker rows | It is what failed: prose in a cell is skimmed, and it loads in every session |
| A YAML or JSON map | Nobody reads it; the Markdown table is the doc people already keep |
| Let the evidence agent find the source itself | It costs a search per run, and its guess is the silent failure above |

## Implementation

- `house-rules.md` §9, `shared/scripts/facts-route.sh` with its test.
- `shared/references/logs.md` (Which source), `shared/references/error-tracker.md`.
- `agents/harris.md`, `skills/debug`, `skills/verify`, `skills/today`.

## Revisit when

- A project needs the map per environment or per region in a way one row cannot hold.
- A second consumer wants the map as data: then give the script a JSON output, not a second file.
