# capo (house-rules): agent guide

Shared coding rules, capo's skills and subagents: a public Claude Code plugin, also linked into `~/.claude` or copied into projects. This file is for working **on** this repo; the rules projects follow are in [`house-rules.md`](house-rules.md).

## Where things are

| Need | Read |
| --- | --- |
| Which folder a file belongs in, and the shape of a skill, agent or script | [`docs/conventions.md`](docs/conventions.md) |
| Why the layout is what it is | [`docs/decisions/`](docs/decisions/README.md), newest first |
| Every source and destination path | [`tools/cli/install-map.mjs`](tools/cli/install-map.mjs) |
| What each skill and agent does | the index in [`README.md`](README.md) |

## Commands

| Command | Does |
| --- | --- |
| `npm run check` | Coverage judgement (the suite under Node's V8 coverage, loop copies remapped onto `project/loop/`; Python statements judged against their floor, branches printed), then shellcheck. CI runs it plus `claude plugin validate`. Run it before every commit |
| `npm test` | The suite with no coverage threshold |
| `npm run coverage` | Remeasure `tools/`, `shared/`, `project/loop/` and the wrapper, judge each line floor, and judge Python statement coverage against its floor |
| `node tools/coverage/python.mjs` | Remeasure Python with `python3-coverage`, tracing subprocesses; prints statement and branch numbers and fails below the committed Python statement floor |
| `node tools/coverage/check.mjs --raise` | Raise each floor to `min(95, floor(measured coverage))` without lowering it |
| `npm run lint` | Only the structure lint, with one line per problem |
| `node tools/cli/index.mjs --write` | Regenerates the README index after a skill or agent is added, renamed or redescribed |
| `claude plugin validate .claude-plugin/plugin.json --strict` | Checks both manifests the way users and the plugin directory will |
| `node tools/cli/house-rules.mjs sync --project=<dir>` | Copies the current checkout into a project; use a scratch folder to see what a change does to projects |

## Guardrails

- **Work in a worktree on a branch, open a draft PR.** With a global install, `~/.claude/skills` links into the main checkout, so an edit there is live in every session at once.
- **Nothing project- or company-specific.** No product, team or customer names, no real ticket ids. Skills read those from each project's Project facts. The example ticket id is `ABC-123`.
- **A moved or renamed file changes three things together:** its links (the lint finds them), `install-map.mjs` when the installer copies it, and the README index.
- **Project destinations are frozen** (`.agents/...`, `.claude/agents/`). Changing one needs a decision record and a migration in `sync`.
- **A skill's `description` decides when it triggers.** Rewording it is a behaviour change, not a cleanup; check with `claude plugin eval .`.
- **More than wording needs a decision record** in `docs/decisions/` (`decide` skill). Accepted records are not edited.
- **Commits:** `<type>(<scope>): <subject>`, one line. No attribution lines.
