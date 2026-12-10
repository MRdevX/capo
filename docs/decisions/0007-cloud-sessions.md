---
id: 0007
title: One shared cloud environment, and a vendored session hook in each project
issues: []
status: accepted
date: 2026-11-15
supersedes: []
superseded_by: []
related: ["HR-0001", "HR-0006"]
areas: [tooling]
---

# HR-0007: One shared cloud environment, and a vendored session hook in each project

> Claude Code cloud sessions (claude.ai/code, the mobile app, `claude --cloud`) use one
> environment, `house`, whose setup script is [`cloud/setup.sh`](../../user/cloud/setup.sh). It installs
> Node 24, pnpm, and Typst, then installs every pnpm lockfile it finds. `sync` vendors
> [`cloud/session-start.sh`](../../project/cloud-session-start.sh) into each project as
> `.agents/cloud-session-start.sh`, and each project runs it from a `SessionStart` hook. Off the
> cloud it does nothing. In the cloud it puts that Node first, seeds env files from their
> `.example`s, installs deps, and runs the project's `cloud:session` script if it has one.
> Projects whose cloud needs differ (for example Node 26 and Postgres in Docker) keep their own
> environment.

## Context

The owner wants to work from the phone with the laptop off, which only cloud sessions allow.
Remote Control needs the Mac awake. What cloud sessions offer (code.claude.com/docs/en/cloud-environments,
read 2026-11-15):

- Ubuntu 24.04 with Node 20 to 22 and a preinstalled pnpm. Four projects pin Node 24 and one
  pins 26, so Node must be installed.
- The setup script is set in the claude.ai UI, not in the repo. It runs as root, and its result
  is cached for about seven days if it finishes in about five minutes.
- Repo `.claude/settings.json` hooks run in single-repo sessions. `~/.claude` (global rules,
  user skills, memory) does not reach the VM, so anything a session needs must be committed.
- The GitHub proxy rejects `gh pr` and `gh issue` (GraphQL). REST `gh api` works.

One project already did this on its own, with its own setup and bootstrap scripts. The same
steps were about to be copied into four more repos.

## Decision

- One environment for every project except the one with its own needs, named `house`: network access **Limited**
  with package managers allowed (nodejs.org, the npm registry, and GitHub release assets are on
  the default allowlist). Setup script: `cloud/setup.sh`. Environment variables:
  `BASH_DEFAULT_TIMEOUT_MS=600000` and `BASH_MAX_TIMEOUT_MS=1800000`. Never put real secrets
  there; anyone using the environment can read them. Use network secrets instead.
- `cloud/session-start.sh` is vendored and locked like the rules and skills. A project wires it
  in `.claude/settings.json` as a `SessionStart` command hook:
  `bash "$CLAUDE_PROJECT_DIR/.agents/cloud-session-start.sh"`.
- Project-specific cloud steps go in a `cloud:session` package script, not in the shared hook.
- `house-pr` opens PRs through `gh api` in cloud sessions.

## Consequences

- **Gains:** a new project needs one hook line to work from the phone. A fix to the bootstrap
  lands everywhere with the next sync.
- **Costs:** the setup script is uploaded by hand, so after editing `cloud/setup.sh` it must be
  loaded again in the environment dialog. Every session pays a `pnpm install` on start (seconds
  when the setup cache is warm).
- **Accepted risks:** native iOS and Android work can't run in the cloud (no Xcode or Android
  SDK). Deploys need Cloudflare credentials the cloud does not have, and stay with CI.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| One environment and bootstrap per project | Five copies of the same steps that must change together |
| Fold the Node 26 project into the shared environment | It needs Node 26 and Postgres in Docker; its environment works and is documented |
| Remote Control only | Needs the Mac on and awake |
| Install Node from the hook instead of the setup script | Repeats a slow download on every session; the setup script is cached |

## Implementation

- `cloud/setup.sh`, `cloud/session-start.sh`
- `bin/house-rules.mjs` (`sync` copies the hook)
- `skills/house-pr/SKILL.md` (cloud PR fallback)
- `README.md` (cloud setup steps)

## Revisit when

- Claude Code lets an environment's setup script live in the repo.
- A second project needs Postgres or another service in the cloud: move that into the shared
  environment.
- The cloud image ships Node 24 or newer.
