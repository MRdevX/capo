---
id: 0016
title: Publish the repo as capo, under MIT, as a Claude Code plugin and marketplace beside sync
issues: []
status: accepted
date: 2026-12-10
supersedes: []
superseded_by: []
related: [HR-0001, HR-0008, HR-0010, HR-0011, HR-0015]
areas: [tooling]
---

# HR-0016: Publish the repo as capo, under MIT, as a Claude Code plugin and marketplace beside sync

> The repo goes public as `MRdevX/capo` under the MIT license. It is its own Claude Code plugin
> marketplace: `/plugin install capo --marketplace MRdevX/capo`. The rules keep the name
> house rules (`house-rules.md`, the `house-rules` CLI, the `.agents/` paths); capo is the
> product name.
> The plugin ships the skills and agents (named for their jobs and a crew, [HR-0017](0017-crew-names.md)) and enables no hooks.
> `sync` and `install` stay for projects that vendor the rules. Before the first public commit,
> every name of a private project, its tickets and its pull requests is replaced with a neutral
> description, and the public repo starts from one commit with no earlier history.

## Context

- Until now the only ways in were a clone plus `install` or `sync`. Both assume the clone sits
  on the same machine, and `onboard` found its templates by resolving the
  `~/.claude/skills` symlink. A stranger had no single-step install.
- `.claude-plugin/plugin.json` already existed, named `mr`, only so `claude plugin eval` would
  accept the repo. `claude plugin validate --profile directory` passed apart from the missing
  license; the plugin costs about 3,500 always-on tokens for 20 skills and 8 agents.
- Decision records, tests and fixtures named the owner's private projects, their tracker ids
  and pull request numbers; one project belonged to another organisation. gitleaks found no
  secrets in the 45 commits, but the history keeps every name.

## Decision

- **License:** MIT, in `LICENSE`, and `license: MIT` in `plugin.json`.
- **Name:** the plugin, marketplace and public repo are `capo`: short, easy to remember, and
  free in the Claude plugin space (`collie`, the first pick, was already used by several
  Claude Code tools). A capo runs a crew and answers to the boss, as the skills do the work and
  stop at each gate for you. Skills read `/capo:handle`; their names are settled in [HR-0017](0017-crew-names.md).
- **Marketplace:** `.claude-plugin/marketplace.json` in this repo lists the one plugin at the
  repo root.
- **No plugin hooks.** The Bash guard, format on edit, post-compaction context
  ([HR-0010](0010-house-hooks.md)) and the outbound gate would apply to every session of every
  installer. They stay opt-in: `sync` wires the project hooks, and the README shows how to add
  each by hand.
- **Skills find their files from the plugin root.** A skill that needs a template or the CLI
  resolves the repo as `${CLAUDE_PLUGIN_ROOT}` first, then the global symlink, then
  `~/.house-rules`. Links between skills and `shared/` stay relative; they resolve in every
  layout.
- **Skills work without Project facts.** A missing fact is inferred from the repo or asked
  for; only the ticket loop requires onboarding, and says so.
- **One-time anonymisation.** The context and options sections of accepted records lose the
  names of private projects, ids and pull request numbers. The numbers and reasoning stay.
  This is the one exception to "accepted records are not edited".
- **Fresh history.** The public `MRdevX/capo` starts from one commit of the cleaned tree. The
  private `MRdevX/house-rules`, with the full history, stays as it is as the archive.

## Consequences

- **Gains:** a two-command install for anyone; listing in the plugin directory becomes possible;
  the rules no longer depend on one machine's layout.
- **Costs:** older records read less concretely; history before the public commit lives only in
  the archive; the plugin namespace makes commands longer (`/capo:handle`).
- **Accepted risks:** a plugin install and a `sync` copy in the same project load each skill
  twice. The README says to use one or the other per project.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Make the existing private repo public as it is | History and records name private projects, including another organisation's |
| Keep `house-rules` as the plugin name | Generic, hard to search for, and long to type before every command |
| Plugin only, retire `sync` | Cloud sessions, colleagues, Codex and Cursor read the vendored copy; a plugin reaches only Claude Code |
| Ship the hooks in the plugin | Blocks force pushes and deploys and runs Biome in every installer's every session, unasked |
| Apache-2.0 | A patent grant matters little for Markdown prompts, and it adds change-notice duties |

## Implementation

- `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `LICENSE`
- `skills/onboard/SKILL.md` (plugin root resolution)
- `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`
- Records HR-0001 to HR-0013 and the loop tests (anonymised)

## Revisit when

- The plugin directory or Claude Code supports per-plugin opt-in hooks.
