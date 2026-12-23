---
id: 0033
title: The loop proves it can sign and push before it claims a ticket, and waits instead of committing unsigned
issues: []
status: accepted
date: 2026-12-23
supersedes: []
superseded_by: []
related: [HR-0009, HR-0025]
areas: [tooling]
---

# HR-0033: The loop proves it can sign and push before it claims a ticket, and waits instead of committing unsigned

> `autopilot` runs `.agents/loop/preflight.mjs` before anything else. It makes a commit in a
> throwaway repo with the project's git settings, signed when `commit.gpgsign` is on, and
> dry-runs a push to `origin`, each with a 30-second limit. A failure stops the run before a
> ticket is claimed. When signing or pushing breaks mid-run, the loop tells the user, refines and
> splits tickets that need no commit, retries every 15 minutes for up to 8 hours, and never
> commits unsigned.

## Context

- An unattended run stood still for about seven hours because the signer would not sign without a
  person there. Nothing had tested signing at the start, when the user could still have fixed it.
- Signers and remotes that need a person tend to wait, not fail: an unlock prompt, a hardware key
  touch, a passphrase. A check without a time limit would hang the same way the run did.
- Git resolves signing settings per checkout (local config, `includeIf`), so a bare temp repo
  can sign with other settings than the project does.
- The implementer had no return for "the work is done but cannot be committed". `parked` leads to
  `worktree remove`, which discards uncommitted work.

## Decision

- **Preflight first.** `preflight.mjs` runs before the fetch and the sweep. Both checks always
  run, so one report names everything that is broken.
- **The commit check** copies the `user`, `author`, `committer`, `gpg` and `commit.gpgsign`
  settings git resolves in the checkout into a throwaway repo, and requires a signature on the
  commit when signing is on.
- **The push check** is a dry run to a branch `origin` does not have. It needs write access and
  changes nothing.
- **Hooks are off in both checks.** They test signing and access; the gate is a separate step.
- **Mid-run,** the implementer returns `stuck` with git's message, the ticket stays claimed and
  its worktree stays, and the loop does only work that needs no commit until the preflight passes.
- **Signing is never turned off,** and the loop never changes a key, signer, remote or credential.

## Consequences

- **Gains:** a broken signer or login shows up in the first minute, while the user is there. A
  break mid-run costs implementation time only, and no work is lost.
- **Costs:** up to a minute at the start in the worst case. A signer that asks for approval asks
  once more per run, and on every retry.
- **Accepted risks:** a signer that is unlocked at the start can lock later, which the mid-run
  rule covers. Server rules on branch names or required signatures are not seen by a dry run.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Commit unsigned and sign later | Re-signing rewrites the epic branch, and a branch that requires signatures refuses it |
| Sign a dangling commit in the project's own repo | Same settings with no copying, but it writes objects into the user's repo |
| `git ls-remote` for the push check | It proves read access only |
| Stop the run on a mid-run failure | Refining and splitting need no commit, and the signer may come back |
| Leave it to each project's `doctor` command | Every project would write the same check, and most would learn they need it the way this one did |

## Implementation

- `project/loop/preflight.mjs`, `project/loop/preflight.test.mjs`
- `skills/autopilot/SKILL.md`, `agents/christopher.md`

## Revisit when

- Runs often end after the 8 hours: wait longer, or end sooner and let the user restart.
- A remote refuses the real push after a passing dry run.
