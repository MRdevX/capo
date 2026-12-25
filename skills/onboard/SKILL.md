---
name: onboard
description: >-
  Setup: Sets up a new or existing repo for the house rules: AGENTS.md with Project facts, the
  CLAUDE.md link, vendored rules and capo skills, decision records, the cloud session hook, and
  a row in the machine's project index if there is one. Use when starting a new project,
  adopting the house rules in an existing repo, or when `house-rules status` reports missing
  facts.
---

Templates come from the house-rules copy this skill was loaded from. Set `HR` to the first that
exists: `${CLAUDE_PLUGIN_ROOT}` (filled in when this skill is loaded from the plugin; it is not a
shell variable, so copy the path as written here), the checkout behind a global link
(`dirname "$(dirname "$(realpath ~/.claude/skills/onboard)")"`), or `~/.house-rules`
(clone it from `https://github.com/MRdevX/capo` if none exists). Work in the project's main
checkout on a branch, never on `main`.

A project whose sessions all have the plugin (on every machine, and in the cloud through the
owner's claude.ai account) takes its skills from the plugin: in step 3 run `sync --plugin`, which
vendors the rules, hooks and loop but not capo's skills and agents, and enables `capo@capo` in
`.claude/settings.json`. Never vendor skills into a project that also has the plugin enabled, or
each skill loads twice ([HR-0040](https://github.com/MRdevX/capo/blob/main/docs/decisions/0040-plugin-for-skills-sync-for-the-rest.md)).

## 1. Learn the repo before writing anything

Read the README, the manifests (`package.json`, `Package.swift`, `Makefile`, …), CI workflows,
git hooks, and any existing `AGENTS.md`, `CLAUDE.md`, `.cursor/rules` or `.agents/`. Note the
remote, default branch, issue tracker (Linear team key or GitHub issues), the gate command and
when it runs, and the app layout. If the repo belongs to someone else's GitHub account or org,
stop and ask before committing there.

## 2. AGENTS.md

Start from `$HR/project/templates/AGENTS.md`, or fold its sections into the existing file. Fill every
Project facts row from what step 1 found; `none` is a valid value, a guess is not. Existing
rules a project file already states stay, unless the house rules now say the same thing.

Make `CLAUDE.md` a symlink to `AGENTS.md` (`ln -s AGENTS.md CLAUDE.md`). If `CLAUDE.md` already
holds rules, move them into `AGENTS.md` first.

## 3. Vendor the rules and skills

For a Node project, copy `$HR/project/templates/house-rules-wrapper.mjs` to `scripts/house-rules.mjs` and add
`"house-rules:sync": "node scripts/house-rules.mjs sync"` to `package.json`. The wrapper clones or
pulls `~/.house-rules`, so cloud sessions and colleagues need nothing else. Otherwise run the CLI
directly. Sync also merges the house hooks (Bash guard, format on edit, context after compaction)
and the house `permissions.deny` rules into `.claude/settings.json`. Before the first sync, show the
user what it will write (`sync --dry-run` lists every file and the settings change) and wait for
their go. Ask who works in the project. If colleagues, Cursor, Codex, Cursor Cloud Agents or cloud
sessions without the account plugin use it, vendor (the default). Sync then links `.claude/skills`
and `.cursor/skills` to `.agents/skills`, writes Cursor's copies of the agents to `.cursor/agents`,
and turns `capo@capo` off in `.claude/settings.json` so nothing loads twice
([HR-0042](https://github.com/MRdevX/capo/blob/main/docs/decisions/0042-vendor-for-every-agent-tool.md)).
Only for a project its owner alone works in, add `--plugin` (the lock remembers it; `--vendor` goes
back). A cloud session loads the plugin only when it is added to the owner's claude.ai account, not
from the repo's settings.

```bash
pnpm house-rules:sync        # or: node ~/.house-rules/tools/cli/house-rules.mjs sync --project=.
```

## 4. Decision records and docs

Create `docs/decisions/README.md` (index table, empty) and copy
`$HR/project/templates/decision-record.md` to `docs/decisions/_template.md`. Copy
`$HR/project/templates/pull_request_template.md` to `.github/` if the repo has none, and
`$HR/project/templates/dependabot.yml` to `.github/dependabot.yml` if it has no update
automation, keeping the entries whose ecosystem the repo has. Write
`docs/agent/stack.md` listing the stack with pinned versions and official doc links, read from
the lockfile.

## 5. Cloud sessions

Add the `SessionStart` hook from the house-rules `user/cloud/README.md` to
`.claude/settings.json`, merging with any existing settings. Steps only this project needs
(a database migration, generated files) go in a `cloud:session` package script.

## 6. Ticket loop (optional)

If the project wants `/autopilot`, copy `$HR/project/templates/ticket-loop.md` and
`ticket-loop.json` to `docs/agent/`, fill in the surfaces, gate lines and tracker, and set the
**Ticket loop** fact. Otherwise the fact is `none`.

## 7. Register it

If the user keeps a machine-wide index of their projects (a file `~/.claude/CLAUDE.md` imports,
such as `~/.claude/environment.md`), add a row (path, remote, stack, tracker, gate). When that file
is a link into a dotfiles repo, commit it in the repo its `realpath` points to.

## 8. Service map (optional)

When the repo has more than one deployable or more than one deploy target (several deploy values
files, Helm charts, compose services, or deploy jobs in the workflows), offer to scan them and
draft `docs/agent/services.md` in the shape house rules §9 describes: one table whose first column
is `Service` (source path, where it runs per environment, logs, errors, how to read the live
version) and `Key` tables for values rows share. A cell the scan cannot fill is `unknown`, never a
guess. After the user has read the draft, add the **Service map** row to the Project facts and
check a row with [`facts-route.sh`](../../shared/scripts/facts-route.sh) `<service>`. One
deployable on one target: no map, and no row.

## Done when

- [`facts-check.mjs`](../../shared/scripts/facts-check.mjs) prints `0 stale`: every path, rule glob,
  command and service-map row the new facts name exists (`/facts-check` explains a hit).
- `node "$HR/tools/cli/house-rules.mjs" status` lists the project with no drift.
- The gate passes.
- One commit per concern (`docs(agents): …`, `chore(agents): vendor house rules`), and a PR in
  the `pr` format.
