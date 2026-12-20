---
id: 0032
title: Get the publishing organization Verified before submitting to the plugin directory, and appeal what the guard needs
issues: []
status: accepted
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0010, HR-0016, HR-0028, HR-0031]
areas: [tooling]
---

# HR-0032: Get the publishing organization Verified before submitting to the plugin directory, and appeal what the guard needs

> The directory takes scripts only from a Verified organization. capo keeps its scripts and its one
> plugin (HR-0031), so it is submitted only after the publishing organization is Verified. A
> validator finding is fixed when the fix keeps the behaviour; a finding on code a safety hook or the
> Linear client needs is appealed, never coded around.

## Context

- HR-0031 says scripts are allowed. That holds only for a Verified organization. The portal's
  Validate on `main` at 7df2751 (v3.4.0) gave 3 blocking findings, 6 "will be refused" and 11
  warnings. `claude plugin validate --strict --profile directory` reports none of them.
- All 3 blocking findings are limits for organizations that are not Verified: file types (scripts,
  `.nvmrc`, `AGENTS.md`, more than 500 KiB besides images), the `bin` field in `package.json`, and
  the `context` key in skill frontmatter.
- Verified needs a paid plan and a domain proven by a DNS TXT record. A person at Anthropic then
  checks that the legal name and website match the domain, and that no rejection was upheld on
  appeal in the past 12 months.
- 3 of the 6 refusals were misreadings with a fix that changes no behaviour. The other 3 are listed
  under Decision.

## Decision

- **Verified first.** No submission before the organization has the status.
- **One plugin stays.** HR-0031 holds apart from its claim that scripts are open to everyone.
- **Fix what costs nothing.** Reword or restructure when behaviour and tests stay the same.
- **Appeal the rest**, with these reasons:

| Finding | Why the code stays |
| --- | --- |
| `project/hooks/guard-bash.sh` reads `DATABASE_URL` | It checks the host to block `DROP` and `TRUNCATE` on a remote database. It sends nothing |
| `project/hooks/guard-bash.sh` could reach the plugin icon | It compares paths to block `rm -rf` outside the project. It runs no file it matches |
| `project/loop/lib/linear-client.mjs` sends `LINEAR_API_KEY` | It sends the key to `https://api.linear.app/graphql`, the host declared in `plugin.json`, and nowhere else |

- **Validate in the portal before a submission.** It takes a branch and submits nothing.

## Consequences

- **Gains:** no skill loses its scripts, and the guard keeps every check.
- **Costs:** the listing waits for a review with no stated duration.
- **Accepted risks:** Anthropic may decline Verified or an appeal. The marketplace install keeps
  working either way.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A Markdown-only plugin in a subfolder | Should pass without Verified, but is the second copy HR-0031 rejected, and about half the skills lose their scripts |
| Drop the `DATABASE_URL` check from the guard | Clears a finding by letting a `DROP` on a remote database through |
| Submit now and appeal everything | Blocking findings stop the form, and an upheld rejection counts against Verified for 12 months |

## Implementation

- `skills/retro/scripts/usage.sh`, `tools/lint/structure.test.mjs`
- `user/hooks/fixtures/outbound-gate.cases`, `user/hooks/outbound-gate.test.mjs`
- `docs/conventions.md`
- The Verified request, the submission and the appeal, at `claude.ai/directory/manage`, by the owner

## Revisit when

- Verified is declined.
- An appeal is declined: move `project/` and `user/` out of the plugin, as HR-0031 lists.
- The directory accepts scripts from other organizations.
