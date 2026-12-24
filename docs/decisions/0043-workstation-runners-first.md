---
id: 0043
title: Run private CI on the workstation first, with a routed hosted fallback, and never self-host public CI
issues: []
status: accepted
date: 2026-12-24
supersedes: []
superseded_by: []
related: [HR-0014]
areas: [ci, security]
---

# HR-0043: Run private CI on the workstation first, with a routed hosted fallback, and never self-host public CI

> Private repositories run their Linux jobs on a self-hosted runner on the workstation first.
> A router sets a runner variable to GitHub-hosted runners while the workstation is off and
> included minutes remain. Public repositories run only on GitHub-hosted runners, which are
> free there, and never on a self-hosted runner.

## Context

- Private repositories on GitHub Free get 2,000 Linux minutes a month per account. With a $0
  Actions budget, a hosted job does not start once they are gone, which stops CI and deploys.
- GitHub has no "self-hosted, else hosted" in `runs-on`. A job that picks the runner needs a
  runner itself, and on a hosted one it cannot start exactly when the budget is spent.
- A self-hosted runner on a public repository runs whatever a fork's pull request asks it to.

## Decision

1. **Private repositories:** a Linux job reads its runner from a variable that defaults to the
   workstation's label:
   `runs-on: ${{ fromJSON(vars.CI_RUNNER || '["self-hosted","Linux","workstation-linux"]') }}`.
   Reusable workflows take the same JSON as a `runner` input.
2. **The router** (a scheduled Worker) sets that variable every five minutes: the workstation
   while one of its Linux runners is online; hosted while none is and the owner's included
   minutes leave more than a reserve; otherwise the workstation. The Actions budget stays $0.
3. **Runners** are one fresh container per job, registered just in time, one slot per repository
   or organisation. Slots on one machine take turns, so one heavy job runs at a time.
4. **Public repositories** never use a self-hosted runner (house rules §10).
5. A job whose toolchain the workstation cannot run (an x64-only SDK on an ARM64 runner) stays
   on a hosted runner and says why in the PR that keeps it there.

## Consequences

- **Gains:** a spent budget no longer stops private CI; normal months use no hosted minutes.
- **Costs:** jobs wait for the workstation while it is on and busy; Docker must be running.
- **Accepted risks:** jobs on the workstation run with its network and Docker VM, so only
  repositories with trusted writers get a slot.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Hosted first, switch to self-hosted when billing fails | A job that failed to start is lost until the switch, and the router must also re-run it |
| A first job that picks the runner | It runs on a hosted runner and cannot start once the budget is spent |
| Self-hosted runners on public repositories | A fork's pull request runs code on the workstation |
