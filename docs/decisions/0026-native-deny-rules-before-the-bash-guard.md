---
id: 0026
title: Add native deny rules in front of the Bash guard, and keep the guard for every form a rule cannot match
issues: []
status: accepted
date: 2026-12-20
supersedes: []
superseded_by: []
related: [HR-0007, HR-0010, HR-0014]
areas: [tooling]
---

# HR-0026: Add native deny rules in front of the Bash guard, and keep the guard for every form a rule cannot match

> `sync` merges a house list of `permissions.deny` rules into each project's `.claude/settings.json`
> for force pushes, pushes to the default branch, deploys and live infrastructure or cluster
> changes. Claude Code checks them on every subcommand, including inside `$()` and subshells,
> where the guard's regex misses them today. `guard-bash.sh` keeps every check it has, because it
> catches forms a rule cannot match (runner prefixes, flags before the subcommand, absolute paths),
> and gains one: a push through an absolute `git` path. This amends HR-0010 with a second layer;
> HR-0010 rejected deny rules *only*, and nothing in it is superseded.

## Context

- HR-0010 rejected "Permission `deny` rules only" for two reasons. The first,
  `cd x && git push origin main`, no longer holds: deny and ask rules "apply when any subcommand
  matches", across `&&`, `||`, `;`, `|`, `&`, newlines, `$()`, subshells and loop bodies
  ([permissions, Compound commands](https://code.claude.com/docs/en/permissions#compound-commands)).
  The second, `pnpm exec wrangler deploy`, still holds: Claude Code strips `timeout`, `nice`,
  `nohup` and leading variable assignments, but not runners such as `npx`, `direnv exec` or
  `docker exec` ([Wrappers](https://code.claude.com/docs/en/permissions#wrappers)).
- The guard on `main` (aa23a00), fed each command as hook input:

  | Command | Guard exit |
  | ------- | ---------- |
  | `git push --force`, piped, after a newline, in a `for` loop | 2 (blocked) |
  | `echo $(git push --force)` | 0 |
  | `(git push --force)` | 0 |
  | `bash -c "git push --force"`, `/usr/bin/git push --force` | 0 |
  | `pnpm exec wrangler deploy`, `kubectl -n prod delete pod x`, `/usr/local/bin/kubectl apply -f x` | 2 |

  A rule catches the `$()` and subshell rows. It misses the runner, flag-first and absolute-path
  rows unless written with leading or middle wildcards, and misses `bash -c` and absolute paths
  entirely: a rule "isn't a security boundary around the program"
  ([What a Bash rule doesn't match](https://code.claude.com/docs/en/permissions#what-a-bash-rule-doesnt-match)).
- Neither layer can see a push to the default branch through the implicit upstream (`git push`
  while on `main`), or combined short flags (`git push -uf`); the command text does not name them.
- A deny rule holds even when a PreToolUse hook allows the call, and "no other level can allow" a
  tool denied at any level
  ([Precedence among rules, hooks, and mods](https://code.claude.com/docs/en/permissions#precedence-among-rules-hooks-and-mods),
  [Settings precedence](https://code.claude.com/docs/en/permissions#settings-precedence)). The
  same section notes that without managed settings or a Team or Enterprise login, an installed mod
  can approve some calls a deny rule refuses.
- Cloud sessions read a repo's `.claude/settings.json`, permissions included, for a single repo;
  multi-repo sessions and project threads read none of its permission rules or hooks
  ([settings, Settings in cloud sessions](https://code.claude.com/docs/en/settings#settings-in-cloud-sessions)),
  so both layers share that gap. Managed settings with `allowManagedPermissionRulesOnly` ignore repo
  rules.

## Decision

- **The deny list.** `tools/cli/settings-permissions.mjs` holds the house rules for: force push
  (`--force`, `-f`, `--force-with-lease`, a `+` refspec, in any position), push to `main` or
  `master` (bare, `HEAD:`, `refs/heads/`), `wrangler deploy`, `wrangler d1 ... --remote`,
  `terraform`, `tofu` and `terragrunt` `apply` and `destroy` (with `run-all`), `kubectl`
  `apply|delete|exec|edit|patch|scale|drain|cordon|rollout restart|rollout undo`, `helm`
  `upgrade|install|uninstall|delete|rollback`, and `gcloud ... deploy|delete`. Each is written with
  a space before a trailing `*` ([Wildcard patterns](https://code.claude.com/docs/en/permissions#wildcard-patterns))
  and, where it helps, a leading-`*` variant for runner prefixes.
- **A must-match table.** The module's test holds, per rule, commands it must match and commands
  it must not (`git push origin x-fix`, `kubectl get pods`), evaluated by a small re-implementation
  of the documented wildcard rules. Before a release that changes the list, the rules are checked
  by hand in a scratch project.
- **Merged like the hooks.** `sync` adds the list to `permissions.deny`, recognises its own rules by
  their exact strings (recorded in the lock), replaces them on every run and leaves the project's
  other rules alone. `status` reports a project missing any of them.
- **The guard stays.** `guard-bash.sh` keeps all its checks and adds a push rule for an absolute
  `git` path. Removing a guard check needs a later record that shows a rule covering every form
  that check catches.
- **Opt-in layers, documented.** The README recommends GitHub rulesets ("Block force pushes",
  "Require a pull request") as the one control every client path obeys, and the Bash sandbox in
  user settings for `bash -c` and scripts.

## Consequences

- **Gains:** pushes and deploys inside `$()` and subshells are blocked; a deny holds even if a
  later hook allows; the overlap means a bug in either layer alone does not open a gap.
- **Costs:** two layers cover the same commands and both must change when the house list does.
  `sync` now writes a project's permissions, which a team may not expect. The real matcher cannot
  be called from a test, so the test checks a re-implementation. No speed gain: the guard still
  runs on every Bash call.
- **Accepted risks:** a too-broad rule blocks a legitimate command in every synced project until
  the next `sync`; the user runs it with `!`. A Claude Code change to matching makes rules stop
  matching silently; the guard still catches what it caught before. `bash -c`, `eval`, scripts,
  the implicit upstream and combined short flags pass both layers; rulesets are the answer there.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Replace the guard's push and infrastructure checks with the rules | The guard blocks runner, flag-first and absolute-path forms today (table above); rules would lose them |
| Keep the guard as the only layer | It misses `$()` and subshells, and fixing that means writing a shell parser in bash |
| Parse the command in the hook (shfmt `--to-json`, tree-sitter-bash, a WASM build of mvdan/sh) | A binary per platform or a WASM load on every call, a rewrite of a security control, and still blind to `eval` and scripts |
| Adopt an open-source guard | A third-party binary on every Bash call in every project, which project owners must approve first; HR-0014 set the precedent of running what is installed and adding nothing |
| Make the sandbox the default | It is set in user or local settings, not the project file `sync` writes, and it filters network by host, so it cannot tell a push from a fetch |

## Implementation

- `tools/cli/settings-permissions.mjs` and its test, `tools/cli/house-rules.mjs` (`sync`, `status`)
- `project/hooks/guard-bash.sh`, `project/hooks/hooks.test.mjs`
- `README.md` (rulesets and sandbox), `docs/reference.md`

## Revisit when

- Claude Code offers a way to test a command against the rules from a script.
- Claude Code strips runner prefixes or resolves absolute paths before matching; then guard checks
  can go, one record each.
- Multi-repo cloud sessions read a repo's permissions.
- The sandbox can be turned on from project settings, or can filter by git operation.
