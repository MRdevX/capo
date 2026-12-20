---
id: 0031
title: List one plugin in the plugin directory, the same one the marketplace serves, with no lite copy
issues: []
status: accepted
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0015, HR-0016, HR-0028]
areas: [tooling]
---

# HR-0031: List one plugin in the plugin directory, the same one the marketplace serves, with no lite copy

> capo is submitted to the plugin directory as the repo root on `main`: the plugin this repo's own
> marketplace already serves. There is no Markdown-only variant, no second folder and no generated
> branch. The plugin ships skills, agents and the scripts they call, and turns on nothing unasked: no
> hooks, MCP or LSP servers, monitors or `bin/`. Hooks, deny rules and the ticket loop stay what a
> project gets by vendoring with `sync`. The lint and CI hold the directory's limits on every PR.

## Context

- The plan was to list a "lite" plugin without scripts and point its users at a "full" one. That
  means two things to keep in step.
- The directory does not ask for it. Scripts are allowed; every version gets validation and a
  security scan, and what the scan cannot follow is held for a reviewer, not refused
  ([pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist),
  [plugin security](https://code.claude.com/docs/en/plugins/security)). No page read states a rule
  or preference for Markdown-only plugins.
- What is refused: a top-level `bin/` on claude.ai and Cowork
  ([platform support](https://claude.com/docs/plugins/platform-support)), gone since
  [HR-0028](0028-no-top-level-bin-in-the-plugin.md); a file over 256 KiB; more than 512 files; a
  README under 40 words; no LICENSE. The repo has 303 tracked files, the largest 35 KB.
- `claude plugin validate .claude-plugin/plugin.json --strict --profile directory` reports nothing
  at 3.3.0. The directory's safety scan and policy review run only in the portal.
- A submission is a repo URL, an optional folder and a tracked branch or tag; each new commit on
  it is scanned ([submit](https://claude.com/docs/plugins/submit)). A marketplace entry can add
  components to a plugin and cannot take any away
  ([marketplace reference](https://code.claude.com/docs/en/plugins/marketplace-reference)), so two
  component sets from one repo would need two folders.
- 12 of the 26 skills and 2 agents call a script in `shared/scripts/` or their own `scripts/`.
  Without them each needs a second, script-free path, written and kept by hand.
- The two tiers already exist ([HR-0016](0016-public-plugin-distribution.md)): the plugin enables
  no hooks, and `sync` vendors rules, skills, hooks and the loop into a project.

## Decision

- **One plugin.** One `plugin.json`, one version, one tracked ref, `main`. The directory listing
  and `MRdevX/capo` as a marketplace serve the same commit.
- **The plugin acts only when a skill is invoked.** No `hooks/`, `monitors/`, `.mcp.json`,
  `.lsp.json` or `bin/` at the root, and no `hooks`, `mcpServers`, `lspServers` or `monitors` key
  in `plugin.json`.
- **The full tier is vendoring.** What acts unasked or edits `.claude/settings.json` lives in
  `project/`, `user/` and `tools/` ([HR-0015](0015-layout-by-destination.md)) and is switched on
  only by `sync`, which `onboard` runs after saying what it writes.
- **Every skill works on a plugin-only install.** Its scripts are linked relatively inside the
  plugin; a missing optional tool is reported, not fatal.
- **A scan finding is fixed on `main`.** Not by a variant made for the directory.
- **Checked.** The structure lint fails on the files and keys above, on a file over 256 KiB, on a
  binary that is not an image and on more than 512 files. CI runs
  `plugin validate --strict --profile directory`.

## Consequences

- **Gains:** nothing to keep in sync; directory users get the same skills as everyone else; a
  change that would get a version refused fails in the PR.
- **Costs:** every merge to `main` is a version the directory scans, so a held scan can delay a
  release there; the plugin can never bundle a hook, even a harmless one.
- **Accepted risks:** the portal scan may hold a version over files the plugin does not run
  (`project/hooks/`, `user/hooks/`, the settings writer in `tools/cli/`). The plugin installed from
  the directory and from this marketplace share the name `capo`; enabling both loads every skill
  twice, as the README already says for a vendored copy.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| A Markdown-only lite plugin kept by hand | Two plugins to maintain, and half the skills lose the scripts they rely on |
| A lite folder or branch generated in CI | Still needs a script-free path in each skill; a build step and a second listing for a rule the directory does not have. [HR-0028](0028-no-top-level-bin-in-the-plugin.md) rejected the subfolder for its links |
| Leave `project/`, `user/` and `tools/` out of the plugin and have `onboard` fetch them | A download at onboarding instead of files the scan has seen. Kept as the answer if the directory objects to those folders |
| Track a release tag or branch instead of `main` | A second ref to move on every release; this marketplace already serves `main` |

## Implementation

- `tools/lint/structure.mjs`, `tools/lint/structure.test.mjs`
- `.github/workflows/ci.yml`
- `README.md`, `docs/reference.md`, `docs/conventions.md`, `skills/onboard/SKILL.md`
- The submission itself, at `claude.ai/directory/manage`, by the owner

## Revisit when

- The directory refuses a version because of scripts or the vendoring folders.
- Plugins gain hooks a user opts into one by one (HR-0016's own trigger).
