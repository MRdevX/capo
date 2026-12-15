---
id: 0019
title: The errors skill reads every error-tracker instance from the facts and drafts before it files
issues: []
status: accepted
date: 2026-12-15
supersedes: []
superseded_by: []
related: [HR-0011, HR-0012]
areas: [tooling]
---

# HR-0019: The errors skill reads every error-tracker instance from the facts and drafts before it files

> `errors` takes its sources from the Project facts: every instance the **Error tracker** fact
> names, plus the **Logs** fact for services that report to no error tracker. It dedupes and
> posts through the tracker adapter of the **Tracker** fact (Jira, Linear or GitHub). It writes
> new issues and updates as drafts, shows one table and stops; it files only after the user
> says go, or unattended when started with an explicit `file` argument. Drafts carry ids,
> counts, releases and stack frames, never personal data from an event.

## Context

- The skill queried one error tracker through one MCP tool and named a second, platform-specific
  source in its text. A project whose facts name another tracker, or two instances of one
  (hosted and self-hosted), got a partial triage that read as complete. HR-0011 says such
  details are Project facts, never skill text.
- A source that was not connected was mentioned once and then left out, so "no errors" and
  "not looked at" could not be told apart in the result.
- Dedupe and filing knew two trackers. The adapters in `shared/references/trackers/` already
  cover three, and every other ticket skill goes through them (HR-0012).
- It created issues, commented and reopened without asking. The other skills that write where
  teammates read (`ticket`, `pr`, `review`) show a draft first. Error events also hold names,
  e-mail addresses and request bodies, which must not be copied into a tracker unseen.

## Decision

- **Sources come from the facts.** Every instance in the Error tracker fact is queried. Logs are
  read only for services the facts say have no error tracker. An optional "Service map" row
  decides which source covers which service when a project has one.
- **Unreachable is not clean.** A source that could not be reached is listed as not checked, with
  the reason.
- **One tracker path.** Search, create, comment and reopen go through the adapter of the Tracker
  fact. The skill names no tracker product of its own.
- **Drafts first.** The skill writes drafts, shows one table (error group, events, first seen,
  release, existing ticket or NEW, proposed action) and stops. Filing needs the user's go, or the
  `file` argument for an unattended run; `argument-hint` says so.
- **No personal data.** Drafts and the report hold ids, counts, releases, links and stack frames
  only.

## Consequences

- **Gains:** the triage covers what the project actually runs; a gap in coverage is visible;
  nothing lands in a shared tracker unread; one place (the adapters) to fix tracker commands.
- **Costs:** an interactive run takes one more turn before issues exist. A scheduled run set up
  before this record files nothing until `file` is added to its prompt.
- **Accepted risks:** with `file`, drafts are posted without a human reading them; the personal
  data rule and the adapter's read-back are the only checks. If that proves too loose, `file` is
  narrowed to comments on existing issues.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep filing by default, add a `draft` argument | The unsafe path stays the default, and the one people forget to change |
| One skill per error tracker or platform | Multiplies skills by what a project runs; the facts already say it |
| Always query logs as well | Noisy and slow where an error tracker already groups the same failures |
| No unattended mode at all | A scheduled triage run is one of the skill's triggers and would only ever produce drafts |

## Implementation

- `skills/errors/SKILL.md`
- `shared/references/error-tracker.md`, `shared/references/logs.md`, `shared/references/trackers/`,
  `shared/references/ticket-creating.md` (read, not changed)

## Revisit when

- The "Service map" row is used by more than one skill: add it to the optional facts in
  `house-rules.md` §9.
- A project needs an error source that is neither an error tracker nor logs.
