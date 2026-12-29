<p align="center"><img src=".claude-plugin/icon.png" width="96" alt="capo"></p>

<h1 align="center">capo</h1>

<p align="center"><em>Your crew for Claude Code. Gabagool not included.</em></p>

capo takes a ticket from first read to pull request in Claude Code: it plans, builds test-first,
reviews the change on four axes, opens the PR and checks the deploy. It does the legwork, then
**stops for your call at every gate**, and nothing leaves your machine until you have seen the
exact text. 27 skills, 10 agents. Works with Linear, Jira or GitHub issues.

## How it works

```mermaid
flowchart TB
    subgraph one [1 · Plan]
        direction LR
        T([Ticket]) --> P[Read the code,<br>ask what is open] --> G1{{✋ you approve the plan}}
    end
    subgraph two [2 · Build and review]
        direction LR
        B[Build test-first] --> R[Review: standards, spec,<br>security, contracts] --> G2{{✋ you approve the green build}}
    end
    subgraph three [3 · Ship]
        direction LR
        PR[Write commit and PR] --> G3{{✋ you approve what leaves the machine}} --> V([Verify the deploy])
    end
    one --> two --> three

    classDef gate fill:#7A2121,stroke:#7A2121,color:#F3EBDD
    class G1,G2,G3 gate
```

Before you see any finding or root cause, `paulie` tries to refute it. Every phase ends with the
result, the proof (a link or `path:line` beside each claim) and the call that is yours to make.

## Install

In Claude Code 2.1.275 or later:

```text
/plugin install capo --marketplace MRdevX/capo
```

Then, once per project, run `/capo:onboard`. It writes your gate command, tracker and PR
conventions into `AGENTS.md` so every session knows them.

**Needs:** `git`, [`gh`](https://cli.github.com) signed in, `jq`, `python3`, Node 20+.
**Optional:** `semgrep`, Linear (`LINEAR_API_KEY` or its MCP), Atlassian `acli` for Jira, an error tracker CLI.

The plugin acts only when you run a skill: it turns on no hooks and puts nothing on your PATH
([HR-0031](docs/decisions/0031-one-plugin-for-the-directory.md)). For the Bash guard, the deny rules,
format on edit and the ticket loop, vendor capo into the project instead: step 3 of `/capo:onboard`,
or the other installs in the [reference](docs/reference.md#other-ways-to-install).
A vendored project also gives Cursor, Codex, colleagues and cloud sessions the skills and agents,
and turns the plugin off there so nothing loads twice ([HR-0042](docs/decisions/0042-vendor-for-every-agent-tool.md)).
In a project only you work in, `sync --plugin` vendors only those and leaves the skills to the
plugin, so they stay current ([HR-0040](docs/decisions/0040-plugin-for-skills-sync-for-the-rest.md)).

## What you type

| Say | It does | Stops for you at |
| --- | --- | --- |
| `/capo:today` | Your tickets, PRs waiting for you, CI and new errors, in one table | nothing; read-only |
| `/capo:ticket ABC-123` | What a ticket says, its PRs, what is actually deployed | before it posts anything |
| `/capo:handle ABC-123` | The whole flow above, from ticket to PR (add `quick` for a small one) | the plan, the green build, anything leaving the machine |
| `/capo:plan ABC-123` | Reads the code, asks you what is open, writes the plan | the plan |
| `/capo:build` | Builds the plan test-first until the gate is green | the green build |
| `/capo:review <branch or PR>` | Reviews a change or a teammate's PR on four axes | posting the review |
| `/capo:pr` | Commits, pushes, opens the draft PR, answers reviewers | each command that leaves the machine |
| `/capo:ci <pr>` | Finds why CI is red (add `fix` to fix it) | the diagnosis |
| `/capo:debug <symptom>` | Finds why something is broken, evidence first | the confirmed cause |
| `/capo:verify ABC-123` | Proves a shipped ticket is live and works, with screenshots | posting the report |
| `/capo:autopilot [epic]` | Works a queue of tickets unattended. An epic gets one draft PR that grows with each ticket, and your review comments on it are answered between tickets. A question that would park a ticket is researched first (add `--decide` to let it take a reversible, well-sourced recommendation) | the finished PR, which you merge, and every parked question |
| `/capo:impact [base]` | Checks whether the diff breaks an app or service that calls this repo | the verdict and, on a break, the expand/contract plan |
| `/capo:migration-check [base]` | Reviews the database migrations in a diff for locks and rollout order | nothing; read-only |
| `/capo:infra-review [base] [plan]` | Reviews a Terraform, Helm, manifest or workflow change before it is applied | nothing; it never applies |
| `/capo:alerts [repo]` | Triages open security alerts, grouped by the fix that closes them (add `fix` for draft PRs) | fix branches, dismissals, rotation |
| `/capo:maintain [deps\|security\|secrets\|pins]` | A maintenance pass: outdated dependencies, advisories, secrets in the history, stale pins, each fix proven by the gate (add `fix` for draft PRs) | the plan, each draft PR; merging, dismissals and rotation stay yours |
| `/capo:incident ABC-123` | Drafts the incident write-up from the investigation | posting it and filing follow-ups |
| `/capo:facts-check` | Finds facts and rules that point at paths or commands that no longer exist | each edit |

The other skills are called by these. Every skill's description starts with its job, so the
slash menu groups them too.

## Meet the crew

The skills send these agents out; you never call them yourself. Each is named for a character
whose job it echoes, and shows up in results with its role beside it: `paulie (skeptic)`.

<table>
<tr>
<td align="center" valign="top" width="25%"><img src="docs/assets/crew/silvio.svg" width="80" alt="silvio" title="The consigliere, keeper of protocol"><br><b><code>silvio</code></b><br>Standards review<br><sub>Checks a diff or plan against the house rules and decision records</sub></td>
<td align="center" valign="top" width="25%"><img src="docs/assets/crew/melfi.svg" width="80" alt="melfi" title="Is that what you really asked for?"><br><b><code>melfi</code></b><br>Spec review<br><sub>Checks the diff against what was asked: missing, partial, extra</sub></td>
<td align="center" valign="top" width="25%"><img src="docs/assets/crew/furio.svg" width="80" alt="furio" title="The bodyguard"><br><b><code>furio</code></b><br>Security review<br><sub>Reads the diff for what an attacker could use</sub></td>
<td align="center" valign="top" width="25%"><img src="docs/assets/crew/paulie.svg" width="80" alt="paulie" title="Trusts nobody"><br><b><code>paulie</code></b><br>Skeptic<br><sub>Tries to refute every claim before you see it</sub></td>
</tr>
<tr>
<td align="center" valign="top"><img src="docs/assets/crew/harris.svg" width="80" alt="harris" title="The agent who builds the case"><br><b><code>harris</code></b><br>Evidence<br><sub>Settles one hypothesis with the cheapest evidence: errors, logs, history</sub></td>
<td align="center" valign="top"><img src="docs/assets/crew/christopher.svg" width="80" alt="christopher" title="Does the jobs"><br><b><code>christopher</code></b><br>Implementer<br><sub>Implements one ticket from the queue</sub></td>
<td align="center" valign="top"><img src="docs/assets/crew/artie.svg" width="80" alt="artie" title="The chef, refines until it is right"><br><b><code>artie</code></b><br>Ticket refiner<br><sub>Rewrites or splits a ticket until it is ready</sub></td>
<td align="center" valign="top"><img src="docs/assets/crew/hesh.svg" width="80" alt="hesh" title="Sizes up a deal fast"><br><b><code>hesh</code></b><br>Ticket sizer<br><sub>Quick check: is the ticket ready, or too big</sub></td>
</tr>
<tr>
<td align="center" valign="top"><img src="docs/assets/crew/meadow.svg" width="80" alt="meadow" title="Reads up, argues both sides"><br><b><code>meadow</code></b><br>Investigator<br><sub>Researches an open decision: options, trade-offs, a recommendation, a link per claim</sub></td>
<td align="center" valign="top"><img src="docs/assets/crew/bobby.svg" width="80" alt="bobby" title="Looks after things, day in, day out"><br><b><code>bobby</code></b><br>Maintainer<br><sub>Makes one upgrade or security fix and proves it: changelog, lockfile, gate</sub></td>
</tr>
</table>

## What stays under your control

- **Nothing leaves the machine unasked.** You see the exact commit message, PR body or comment first; the opt-in [`outbound-gate`](user/hooks/outbound-gate.sh) hook then asks once for that command.
- **Every phase ends the same way:** Result, Proof, Your call. About 10 lines.
- **Every agent run is one table row:** who ran, what it was asked, its verdict, the deciding line.
- **State lives in a file, not the chat:** `docs/plans/<ticket>.md` in your project, so a fresh session picks up where the last one stopped.
- **The plugin turns on no hooks.** Each one is opt-in; see [the hooks](docs/reference.md#opt-in-hooks).

## What stops a destructive command

`sync` puts two layers in each project ([HR-0026](docs/decisions/0026-native-deny-rules-before-the-bash-guard.md)). Neither replaces the server-side one.

| Layer | Catches | Misses |
| --- | --- | --- |
| House `permissions.deny` rules in `.claude/settings.json` | Force pushes, pushes to `main` or `master`, deploys, cluster and infrastructure changes, also inside `$()` and subshells | Flags before the subcommand (`kubectl -n prod delete`), most runner prefixes, absolute paths |
| [`guard-bash.sh`](project/hooks/guard-bash.sh), a `PreToolUse` hook | The same commands with runner prefixes, flags first and absolute paths | `$()` and subshells |
| GitHub rulesets: "Block force pushes", "Require a pull request" on the default branch | Every push to GitHub from any client, Claude or not | Anything outside GitHub; each repo sets its own |
| The Bash [sandbox](https://code.claude.com/docs/en/sandboxing), in user settings | `bash -c`, scripts and whatever they run, by limiting writes and network | It filters by host, so it cannot tell a push from a fetch |

Both local layers miss `bash -c "…"`, `eval`, a script that pushes, a push through the implicit upstream (`git push` while on `main`) and combined short flags (`git push -uf`). Rulesets cover those for git; the sandbox is the opt-in for the rest. A rule that blocks a command you meant to run: run it yourself with `!`.

## More

- [Reference](docs/reference.md): where each rule lives, other installs, hooks, names from before 2.0
- [Decision records](docs/decisions/README.md): why things are the way they are
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

<details>
<summary><b>Every skill and agent</b> (generated by <code>node tools/cli/index.mjs --write</code>)</summary>

<!-- index:start -->
| Name | Kind | Job | What it does | Mentioned by | Bundled |
| --- | --- | --- | --- | --- | --- |
| [`alerts`](skills/alerts/SKILL.md) | skill | Debug | Triages a repository's open security alerts | maintain, bobby |  |
| [`autopilot`](skills/autopilot/SKILL.md) | skill | Queue | Drains an epic, a Linear project, or the agent-ready queue unattended | onboard, refine, meadow | 2 references |
| [`build`](skills/build/SKILL.md) | skill | Build | Implement a planned ticket from docs/plans/&lt;ticket>.md in a loop | debug, handle, plan, review, furio |  |
| [`ci`](skills/ci/SKILL.md) | skill | CI | Finds why CI failed on a PR or branch | alerts, handle, bobby |  |
| [`cleanup`](skills/cleanup/SKILL.md) | skill | Build | Boy-scout refactoring to the house rules | autopilot, christopher |  |
| [`debug`](skills/debug/SKILL.md) | skill | Debug | Evidence loop for a production or staging problem | handle, incident, ticket, verify, harris, paulie |  |
| [`decide`](skills/decide/SKILL.md) | skill | Plan | Reads and writes decision records (DR-NNNN) in docs/decisions |  |  |
| [`errors`](skills/errors/SKILL.md) | skill | Debug | Triages production errors | alerts, today |  |
| [`facts-check`](skills/facts-check/SKILL.md) | skill | Setup | Finds drift between what the Project facts and local rules say and what the repo is | impact, onboard |  |
| [`grill`](skills/grill/SKILL.md) | skill | Plan | Grill the user relentlessly about a plan, decision, or idea | handle, plan |  |
| [`handle`](skills/handle/SKILL.md) | skill | Ticket | Lead a ticket (ABC-123) end to end in this session | build, review, ticket, harris, meadow, melfi, paulie, silvio |  |
| [`impact`](skills/impact/SKILL.md) | skill | Review | Checks whether the current diff breaks a consumer of this repo | review | 3 scripts |
| [`incident`](skills/incident/SKILL.md) | skill | Debug | Writes an incident summary or post-mortem draft from an investigation that already happened |  |  |
| [`infra-review`](skills/infra-review/SKILL.md) | skill | Review | Reviews an infrastructure change before it is applied |  |  |
| [`maintain`](skills/maintain/SKILL.md) | skill | Build | Runs a maintenance pass on a repository | alerts, bobby |  |
| [`migration-check`](skills/migration-check/SKILL.md) | skill | Review | Reviews the database migrations in a diff for what hurts in production |  |  |
| [`omerta`](skills/omerta/SKILL.md) | skill | Build | The house comment bar | cleanup, review |  |
| [`onboard`](skills/onboard/SKILL.md) | skill | Setup | Sets up a new or existing repo for the house rules | autopilot, facts-check |  |
| [`plan`](skills/plan/SKILL.md) | skill | Plan | Plan a ticket (ABC-123) before any code is written | build, debug, handle, infra-review, ticket, meadow |  |
| [`pr`](skills/pr/SKILL.md) | skill | PR | Writes the pull request title and body in the house format (overview, before/after change table, breaking changes, affected endpoints, how to test, plus the project's extra sections), commits and pushes the branch, opens the PR as a draft, and answers or addresses review comments on the user's own PR | alerts, autopilot, build, handle, maintain, onboard, review, christopher | 1 references |
| [`refine`](skills/refine/SKILL.md) | skill | Ticket | Brings a ticket up to the definition of ready from what the code, decision records, epic and siblings already settle, splits one past the size line into ready backlog sub-issues, and un-parks loop parks | autopilot, meadow |  |
| [`retro`](skills/retro/SKILL.md) | skill | Setup | Monthly upkeep of capo's skills, agents and hooks |  | 2 scripts |
| [`review`](skills/review/SKILL.md) | skill | Review | Reviews the changes since a fixed point (commit, branch, tag, or merge-base) on Standards, Spec, Security and Contracts, verifies every finding, and for a teammate's PR builds a plain-words review doc and posts the review with its verdict | build, handle, impact, infra-review, maintain, migration-check, pr, retro, tdd, ticket, christopher, furio, melfi, paulie, silvio | 3 references, 1 scripts |
| [`tdd`](skills/tdd/SKILL.md) | skill | Build | Test-driven development | build | 2 references |
| [`ticket`](skills/ticket/SKILL.md) | skill | Ticket | Context and deploy state of a tracker ticket (Jira, Linear or GitHub issue) | debug, handle, impact, incident, plan, verify, christopher, melfi | 1 references |
| [`today`](skills/today/SKILL.md) | skill | Day | Morning digest for the user | handle |  |
| [`verify`](skills/verify/SKILL.md) | skill | Verify | Verify a shipped ticket on its environments | debug, handle, incident, ticket, harris | 1 references |
| [`artie`](agents/artie.md) | agent | Ticket refiner | Decides whether a parked, under-specified or oversized ticket can be made ready from the code, decision records, epic and siblings, and returns the rewrite as patch operations or a split into pieces that each fit the definition of ready | autopilot, refine |  |
| [`bobby`](agents/bobby.md) | agent | Maintainer | Makes one maintenance fix in the worktree it is given | alerts, maintain |  |
| [`christopher`](agents/christopher.md) | agent | Implementer | Implements one ticket in the worktree it is given and commits it for the loop's epic branch, or opens its PR in workspace mode, answers review comments on the epic PR, or finishes the epic branch | autopilot |  |
| [`furio`](agents/furio.md) | agent | Security review | Read a diff for security defects it introduces, reopens or exposes | alerts, build, handle, infra-review, maintain, review, bobby, silvio |  |
| [`harris`](agents/harris.md) | agent | Evidence | Settle one hypothesis about a production or staging problem with the cheapest evidence | debug, handle, review, verify, paulie |  |
| [`hesh`](agents/hesh.md) | agent | Ticket sizer | Judges one ticket against the definition of ready and returns a small JSON verdict (ready, too big, gaps, surfaces, model tier) | autopilot |  |
| [`meadow`](agents/meadow.md) | agent | Investigator | Research one open decision | autopilot, handle, maintain, plan, refine |  |
| [`melfi`](agents/melfi.md) | agent | Spec review | Check a diff against what was asked | autopilot, build, handle, review |  |
| [`paulie`](agents/paulie.md) | agent | Skeptic | Adversarially verify one claim before it reaches the user or a teammate's PR | build, debug, handle, maintain, plan, review, furio |  |
| [`silvio`](agents/silvio.md) | agent | Standards review | Check a diff or a docs/plans/&lt;ticket>.md plan against the house rules, the project's accepted decision records and its documented standards (AGENTS.md, CLAUDE.md, CLAUDE.local.md, path-scoped .claude/rules, reviewer lessons, a review checklist) plus a fixed code-smell baseline | build, handle, plan, review |  |
<!-- index:end -->

</details>

## License

[MIT](LICENSE). Parts are adapted from other MIT-licensed skills; see [`NOTICE.md`](NOTICE.md).
