---
id: 0014
title: Every change gets a security scan, and a security read when it touches a security surface
issues: []
status: accepted
date: 2026-12-10
supersedes: []
superseded_by: []
related: [HR-0010, HR-0011]
areas: [tooling]
---

# HR-0014: Every change gets a security scan, and a security read when it touches a security surface

> `/mr-build` and `/mr-review` run `sec-scan.sh` on the changed files every time, and the
> `mr-sec` agent whenever the diff touches a security surface (auth, entry points, input,
> queries, data about people, secrets, supply chain). A finding must name the attacker, the
> input, the path, the missing control and the asset, and is judged by `mr-skeptic` like any
> other finding. Security is its own axis in the findings table. The quick lane does not skip
> it. Project specifics are Project facts, never skill text.

## Context

- The only security review of code was "the project's auditor agents", which one project has.
  Everywhere else security fell to the generic correctness pass.
- The quick lane ran no review agents beyond the build's own check and had no security reason
  to leave it. Group review launched no auditors at all.
- No gate ran a secret scan on the branch, static analysis or a dependency check. Secret
  scanning happened only at commit time, in projects that vendor the Bash guard (HR-0010).
- The rules had two security lines: validate at the boundary, never commit secrets.
- Generic security reviews are noisy. Published numbers from one large audit harness: about
  half of medium and low findings were noise, and rejection at validation fell from 40% to 11%
  only after hunters stopped grading their own findings
  (https://blog.cloudflare.com/build-your-own-vulnerability-harness).

## Decision

- **Scan, always.** `skills/mr-work/scripts/sec-scan.sh <base>` scans the changed files,
  committed or not: gitleaks, semgrep with the project's own local rule files and metrics off,
  a dependency check when a lockfile changed, actionlint and zizmor when a workflow changed. A
  missing tool is skipped and named; a skipped scan is reported as skipped, not as clean.
- **Read, on a trigger.** `mr-sec` runs when the diff touches a surface in
  `skills/mr-work/references/security.md`, or when the scan reported anything. It reads removed
  lines first and returns only findings that are introduced, reopened or exposed by the change.
- **One bar.** A finding names who, input, path with `file:line`, missing control and asset.
  Hardening with no reachable violation is dropped. Data about a person in logs or payloads,
  missing authorization, a removed control and a fail-open default are never "hardening".
- **Same verification and labels as every other axis.** `mr-skeptic` judges; the review labels
  (Blocker, Should fix, Question) carry severity. No separate scale.
- **One security read per diff.** Where a repo ships its own security auditor, `mr-sec` reads
  that file as its checklist and the auditor is not launched as well.
- **A flag, not a verdict, for data protection.** A new collection, storage or sharing of data
  about people is reported to the user for sign-off by whoever the **Data protection** fact
  names.

## Consequences

- **Gains:** the same security pass in every project and in every lane; secrets and workflow
  mistakes are caught before a PR exists; teammates' PRs get a security axis with the same
  noise bar as the rest.
- **Costs:** one more agent on diffs that touch a security surface, and a few seconds of scan
  on every build and review. The scan reads whole changed files, so it can report something
  older than the branch, which then has to be checked against the base.
- **Accepted risks:** an agent read misses things; one run of an audit finds roughly half of
  what repeated runs find (same source). This pass lowers risk and replaces neither human
  review nor the project's CI scanners. If it proves noisy, `/mr-review calibrate` shows which
  comments landed and the drop list in `security.md` is tightened.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Install a third-party security skill or plugin as is | Not wired to `mr-skeptic` or the findings table, and a new tool in every project, including ones whose owner must approve tools first |
| Add security rows to `mr-standards` | A rules check reads for conformance; an attack path needs callers, siblings and removed lines read with a different question |
| Run `mr-sec` on every diff | Most diffs touch no security surface; the scan covers those for seconds instead of an agent run |
| Keep relying on each project's auditor agents | Only one project has them, and the quick lane and group mode never reached them |
| semgrep registry rule packs by default | Fetches rules over the network on each run; local rule files keep the scan offline and reviewable |

The finding bar is adapted from the diff-review workflow of Cloudflare's `security-audit`
skill (MIT, https://github.com/cloudflare/security-audit-skill).

## Implementation

- `skills/mr-work/references/security.md`, `skills/mr-work/scripts/sec-scan.sh`,
  `skills/mr-work/tests/sec-scan.test.mjs`
- `agents/mr-sec.md`
- `skills/mr-build/SKILL.md`, `skills/mr-review/SKILL.md`, `skills/mr-review/references/groups.md`,
  `skills/mr-work/SKILL.md`, `skills/mr-work/references/output.md`, `skills/mr-plan/SKILL.md`,
  `skills/mr-pr/SKILL.md`, `agents/mr-ticket-implementer.md`
- `house-rules.md` §10 and the **Security**, **Security scan** and **Data protection** facts

## Revisit when

- Calibration shows security comments are mostly ignored or mostly wrong.
- A project needs the scan to block in CI as well; that is the project's own workflow, not this
  script.
