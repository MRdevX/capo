# Conventions for this repo

How files here are named, placed and shaped. `npm test` runs [`tools/lint/structure.mjs`](../tools/lint/structure.mjs), which fails on every rule marked **checked**. Where a file goes: [HR-0015](decisions/0015-layout-by-destination.md).

## Where a file goes

| The file is | It goes in |
| --- | --- |
| A skill | `skills/<name>/SKILL.md`, named with the plain word for its job ([HR-0018](decisions/0018-plain-skill-names-and-job-labels.md)) |
| A subagent | `agents/<name>.md`, named for a crew character whose role echoes its job ([HR-0017](decisions/0017-crew-names.md)) |
| A reference or script one skill uses | that skill's `references/` or `scripts/`; output templates in `assets/`. Nothing else at the skill root (**checked**) |
| A reference or script two or more skills or agents use | `shared/references/` or `shared/scripts/`, named by subject (`review-posting.md`). A link from one skill into another is an error (**checked**) |
| Copied into a project by `sync` | `project/`, at the path it has under the project's `.agents/` |
| Copied into a project by hand at onboarding | `project/templates/` |
| Set up on a machine by hand | `user/` |
| The CLI, the lint, their tests | `tools/` |
| A trigger eval for a skill | `evals/<case>/`, see [`evals/README.md`](../evals/README.md) |
| A test | beside the file it tests, named after it (`house-rules.test.mjs`). Fixtures in a `fixtures/` folder. `sync` copies neither |
| An image the README or docs show | `docs/assets/` |
| A new source or destination path | [`tools/cli/install-map.mjs`](../tools/cli/install-map.mjs), nowhere else |

## A skill

```markdown
---
name: example
description: >-
  Review: What it does, in one sentence. Use when <the trigger>.
argument-hint: "<ticket>"
---

One paragraph: what the skill is for and what it never does.

## 1. First step

## 2. Second step

## Report
```

| Rule | Checked |
| --- | --- |
| Frontmatter keys in this order: `name`, `description`, `argument-hint`, `model`, `effort`, `context`, `disable-model-invocation`. No others | yes |
| `name` is the folder name | yes |
| `description` is a folded `>-` block: a job label, what it does, then `Use when ...` | the block style |
| The job label is one of Day, Ticket, Plan, Build, Review, PR, CI, Debug, Verify, Queue, Setup, followed by `: ` ([HR-0018](decisions/0018-plain-skill-names-and-job-labels.md)) | yes, in this repo |
| `argument-hint` is double-quoted | yes |
| No H1. The frontmatter name is the title | yes |
| Steps that run in order are `## 1. ...`, `## 2. ...`, consecutive | yes |
| The section that says what comes back to the user is `## Report` (not Return, Output, Hand back, Hand off) | yes |
| `SKILL.md` stays under 250 lines; detail moves to `references/` | yes |

## A subagent

| Rule | Checked |
| --- | --- |
| Frontmatter keys in this order: `name`, `description`, `tools`, `disallowedTools`, `model`, `effort`, `maxTurns`, `skills`, `color` | yes |
| `name` is the file name | yes |
| `description` starts with the agent's role and `: ` (`Security review: ...`). A new role is added to `AGENT_ROLES` in the lint | yes |
| The section that says what it hands back is `## Return` | yes |

## Citing another file

| Where | Write | Checked |
| --- | --- | --- |
| In prose | A relative link: ``[`output.md`](../../shared/references/output.md)`` | it resolves; no "the `x` skill's `references/...`" |
| A script with arguments | The link, then the arguments: ``[`plan-path.sh`](../../shared/scripts/plan-path.sh) `ABC-123` `` | it resolves |
| Inside a fenced command | `<shared>/scripts/md2adf.py`, with `<shared>` defined once in that file | no `<skill>/` placeholder |
| A file that exists only in a project (`.agents/ticket-format.md`, `docs/agent/ticket-loop.md`) | A link relative to the vendored location | skipped |

## A shell script

```bash
#!/usr/bin/env bash
# What it does, in one line.
# Usage: name.sh <arg> [optional]
set -euo pipefail
```

| Rule | Checked |
| --- | --- |
| `#!/usr/bin/env bash`. The scripts in `user/hooks/` are zsh, the shell they run under | yes |
| Line 2 is a comment that says what the script does | yes |
| `set -euo pipefail`. A hook uses `set -uo pipefail` and says "Fails open" in its header: a broken hook must not block the session. A script that collects each step's exit status (`sec-scan.sh`) also uses `-uo` and says why | the `set` line |
| kebab-case with the `.sh` suffix | yes |
| Git lookups come from [`shared/scripts/lib/git.sh`](../shared/scripts/lib/git.sh) (`main_root`, `default_branch`, `default_owner`, `repo_slug`); `post-compact.sh` keeps its own copy, pinned by a test | yes, for the main checkout and the owner |
| The header doubles as help: `usage` from [`shared/scripts/lib/usage.sh`](../shared/scripts/lib/usage.sh) prints it | no |
| `npm run lint:sh` (shellcheck) is clean | in CI |

## What the plugin ships

The plugin is the repo root, and the plugin directory lists the same commit this repo's marketplace serves ([HR-0031](decisions/0031-one-plugin-for-the-directory.md)). There is no second, smaller copy to keep in step.

| Rule | Checked |
| --- | --- |
| No `bin/`, `hooks/`, `monitors/`, `.mcp.json` or `.lsp.json` at the root, and no `hooks`, `mcpServers`, `lspServers` or `monitors` key in `plugin.json`: the plugin acts only when a skill is invoked | yes |
| What acts unasked or edits `.claude/settings.json` lives in `project/`, `user/` or `tools/`, and only `sync` switches it on | no |
| A skill works on a plugin-only install: it reaches its scripts by relative link, and reports a missing optional tool instead of failing | the links |
| No file over 256 KiB, no binary that is not an image, no more than 512 files | yes |
| `claude plugin validate .claude-plugin/plugin.json --strict --profile directory` passes | in CI |
| A finding from the directory's scan is fixed on `main`, never in a variant made for the directory | no |
| A finding on code a safety hook or the Linear client needs is appealed, not coded around ([HR-0032](decisions/0032-verified-before-the-directory.md)). The portal's Validate takes a branch and finds more than the CI check | no |

## Code

| Rule | Checked |
| --- | --- |
| No code file over 400 lines, tests aside; split it by responsibility | yes |
| Loop scripts take `out`, `fail`, `parseArgs` and the park marker from `project/loop/lib/cli.mjs`; a script's exit codes are listed in its header | the import |
| Loop tests fake `gh` and Linear with the helpers in `project/loop/fixtures/` (`loop-repo.mjs`, `fake-gh.mjs`, `fake-linear-fetch.mjs`) | no |
| Python: a module another script imports is snake_case (`proto_diff.py`), a script run from the command line is kebab-case (`contract-check.py`) | no |
| A Python script's `--selftest` runs in `npm test` through [`tools/selftest.test.mjs`](../tools/selftest.test.mjs) | no |
| `.claude-plugin/plugin.json` and `package.json` carry the same version | yes |

## Words

| Rule | Checked |
| --- | --- |
| No leftover merge-conflict marker, in any file | yes |
| The example ticket id is `ABC-123` (GitHub: `#123`), the example guarantee id `AREA-1` | yes, in what agents read |
| "decision record", not "ADR" | yes, in what agents read |
| The required Project facts are listed in `install-map.mjs`; `house-rules.md` §9 and `project/templates/AGENTS.md` carry the same rows in the same order | yes |
| Accepted decision records are not edited, apart from link targets a move broke | no |
