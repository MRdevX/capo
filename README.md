# capo

*Your crew for Claude Code. Gabagool not included.*

Your house rules and a ticket-to-PR workflow for Claude Code, as 20 skills and 8 subagents.
A capo runs the crew and answers to you: it does the legwork and waits for your word. Give it
a ticket and it plans, builds test-first, reviews the change on four separate axes (standards,
spec, security, contracts), writes the pull request and checks the deploy. It stops for your
call at each gate, and nothing leaves your machine (a push, a PR, a ticket comment) until you
have seen the exact text.

Works with Linear, Jira or GitHub issues. The same files are read by Claude Code, Codex and
Cursor when vendored into a project.

## Install

In Claude Code (2.1.275 or later):

```text
/plugin install capo --marketplace MRdevX/capo
```

Or in two steps: `/plugin marketplace add MRdevX/capo`, then
`/plugin install capo@capo`. Skills appear as `/capo:handle`, `/capo:review`
and so on.

**Needs:** `git`, [`gh`](https://cli.github.com) signed in, `jq`, `python3`, Node 20 or later.
**Optional:** `semgrep` (security scan), `LINEAR_API_KEY` or the Linear MCP for Linear, Atlassian's
`acli` for Jira, and an error tracker or logs CLI for production checks.

**Then, once per project:** run `/capo:onboard`. It writes a **Project facts**
table into `AGENTS.md` (your gate command, tracker, PR conventions, where slices live) and
copies the rules file so every session loads it. Skills work without it, inferring what they
can, but they are sharper with it.

## Use it

These are all you type, grouped by the job. Each name is the plain word for it, so
`/capo:review 412` reviews PR 412. The other skills and the crew are called by these.

| Job | Say | It does | Crew it sends | It stops for you at |
| --- | --- | --- | --- | --- |
| Day | `/capo:today` | Your tickets, PRs waiting for you, CI, new errors, in one table | | nothing; read-only |
| Ticket | `/capo:ticket ABC-123` | What a ticket says, its PRs, what is actually deployed; comments on it or files a new one | | nothing; read-only until it posts |
| Ticket | `/capo:handle ABC-123` | Takes one ticket from start to PR through the steps below (small ticket: add `quick`) | all of them | the plan, the green build, anything leaving the machine |
| Plan | `/capo:plan ABC-123` | Reads the code, asks you what is open, writes the plan | `silvio`, `paulie` | the plan |
| Build | `/capo:build` | Builds the plan test-first until the gate is green | `silvio`, `melfi`, `furio`, `paulie` | the green build |
| Review | `/capo:review <branch or PR>` | Reviews a change or a teammate's PR on four axes | `silvio`, `melfi`, `furio`, `paulie` | posting the review (a teammate's PR only) |
| PR | `/capo:pr` | Commits, pushes, opens the draft PR, answers reviewers | | each command that leaves the machine |
| CI | `/capo:ci <pr>` | Finds why CI is red (add `fix` to apply the fix) | | the diagnosis, unless asked to fix |
| Debug | `/capo:debug <symptom>` | Finds why something is broken, evidence first | `harris`, `paulie` | the confirmed cause |
| Verify | `/capo:verify ABC-123` | Proves a shipped ticket is live and works, with screenshots | `harris` | posting the report |
| Queue | `/capo:autopilot [epic]` | Works a queue of tickets unattended | `christopher`, `artie`, `hesh` | the final PR |

Every skill's description starts with its job (`Review: ...`), so the slash menu shows it too.
Without the plugin (a vendored or global install) the same names work without the prefix:
`/ticket ABC-123`. A built-in command with the same name (`/plan`) wins there; say it in plain
words instead ("plan ABC-123").

### The crew

The agents the skills send out, each named for a character whose job it echoes. You never call
them yourself. Wherever one is named in a result, its role is beside it: `paulie (skeptic)`.

| Agent | Role | Its job | Why the name | Sent by |
| --- | --- | --- | --- | --- |
| `silvio` | Standards review | Checks a diff or plan against the house rules, decision records and repo standards | The consigliere, keeper of protocol | `handle`, `review`, `build`, `plan` |
| `melfi` | Spec review | Checks the diff against what was asked: missing, partial, extra | "Is that what you really asked for?" | `review`, `handle`, `build` |
| `furio` | Security review | Security read of the diff | The bodyguard | `review`, `build`, `handle` |
| `paulie` | Skeptic | Tries to refute every claim before you see it | Trusts nobody | `review`, `debug`, `handle`, `plan`, `build` |
| `harris` | Evidence | Finds the cheapest evidence for one hypothesis | The agent who builds the case | `debug`, `verify`, `handle`, `review` |
| `christopher` | Implementer | Implements one ticket in the queue | Does the jobs | `autopilot` |
| `artie` | Ticket refiner | Rewrites or splits a ticket until it is ready | The chef, refines until it is right | `autopilot`, `refine` |
| `hesh` | Ticket sizer | Quick check: is the ticket ready, too big | Sizes up a deal fast | `autopilot` |

### Coming from earlier names

Seven skills were renamed in 2.0 ([HR-0018](docs/decisions/0018-plain-skill-names-and-job-labels.md)).
The rest dropped only the `mr-` prefix: `handle` was `mr-work`, `autopilot` was `mr-ticket-loop`,
`refine` was `mr-ticket-refine`, `omerta` was `mr-comments`, `decide` was `mr-decision`, `onboard`
was `mr-onboard-project`.

| Now | In 1.0 | Before that |
| --- | --- | --- |
| `today` | `roundup` | `mr-triage` |
| `ticket` | `fetch` | `mr-ticket` |
| `plan` | `scout` | `mr-plan` |
| `debug` | `probe` | `mr-investigate` |
| `review` | `vet` | `mr-review` |
| `pr` | `deliver` | `mr-pr` |
| `ci` | `rescue` | `mr-fix-ci` |

Agents: `mr-standards` → `silvio`, `mr-sec` → `furio`, `mr-spec` → `melfi`, `mr-skeptic` →
`paulie`, `mr-evidence` → `harris`, `mr-ticket-implementer` → `christopher`, `mr-ticket-refiner` →
`artie`, `mr-ticket-triage` → `hesh`. The next `sync` or `install` removes the old copies.

## What you see and what you control

- **Every phase ends with three parts:** Result, Proof (a link or `path:line` next to each claim), Your call. About 10 lines.
- **Every subagent run is one table row:** who ran, what it was asked, its verdict, the deciding line.
- **Nothing leaves the machine unasked.** The agent shows the exact commit message, PR body or comment, then the opt-in [`outbound-gate`](user/hooks/outbound-gate.sh) hook asks once for that command.
- **State lives in a file, not the chat:** `docs/plans/<ticket>.md` in the project. A fresh session picks up from it.

## Where a rule lives

| Looking for | File |
| --- | --- |
| What the agent prints in chat and when it stops | [`shared/references/output.md`](shared/references/output.md) |
| How a tracker comment, PR body or review is written | [`shared/references/writing.md`](shared/references/writing.md) |
| How a decision is put to you | [`shared/references/decisions.md`](shared/references/decisions.md) |
| What needs approval before it leaves the machine | [`user/hooks/outbound-gate.jq`](user/hooks/outbound-gate.jq) |
| What is blocked outright in a project (force push, deploys, `rm -rf` outside it) | [`project/hooks/guard-bash.sh`](project/hooks/guard-bash.sh) |
| Phases and gates of the ticket flow | [`skills/handle/SKILL.md`](skills/handle/SKILL.md) |
| Coding rules, and the Project facts each project fills in (§9) | [`house-rules.md`](house-rules.md) |
| Why a rule is what it is | [`docs/decisions/`](docs/decisions/README.md) |

Search everything: `rg <words> skills agents shared project user house-rules.md`.

## Every skill and agent

Generated from the files by `node tools/cli/index.mjs --write`; `npm test` fails when it is stale.

<!-- index:start -->
| Name | Kind | Job | What it does | Mentioned by | Bundled |
| --- | --- | --- | --- | --- | --- |
| [`autopilot`](skills/autopilot/SKILL.md) | skill | Queue | Drains an epic, a Linear project, or the agent-ready queue unattended | onboard, refine |  |
| [`build`](skills/build/SKILL.md) | skill | Build | Implement a planned ticket from docs/plans/&lt;ticket>.md in a loop | handle, plan, review, furio |  |
| [`ci`](skills/ci/SKILL.md) | skill | CI | Finds why CI failed on a PR or branch | handle |  |
| [`cleanup`](skills/cleanup/SKILL.md) | skill | Build | Boy-scout refactoring to the house rules | autopilot, christopher |  |
| [`debug`](skills/debug/SKILL.md) | skill | Debug | Evidence loop for a production or staging problem | handle, ticket, verify, harris, paulie |  |
| [`decide`](skills/decide/SKILL.md) | skill | Plan | Reads and writes decision records (DR-NNNN) in docs/decisions |  |  |
| [`errors`](skills/errors/SKILL.md) | skill | Debug | Triages production errors | today |  |
| [`grill`](skills/grill/SKILL.md) | skill | Plan | Grill the user relentlessly about a plan, decision, or idea | handle, plan |  |
| [`handle`](skills/handle/SKILL.md) | skill | Ticket | Lead a ticket (ABC-123) end to end in this session | build, review, ticket, harris, melfi, paulie, silvio |  |
| [`omerta`](skills/omerta/SKILL.md) | skill | Build | The house comment bar | cleanup, review |  |
| [`onboard`](skills/onboard/SKILL.md) | skill | Setup | Sets up a new or existing repo for the house rules | autopilot |  |
| [`plan`](skills/plan/SKILL.md) | skill | Plan | Plan a ticket (ABC-123) before any code is written | build, debug, handle, ticket |  |
| [`pr`](skills/pr/SKILL.md) | skill | PR | Writes the pull request title and body in the house format (overview, before/after change table, breaking changes, affected endpoints, how to test, plus the project's extra sections), commits and pushes the branch, opens the PR as a draft, and answers or addresses review comments on the user's own PR | autopilot, build, handle, onboard, review, christopher | 1 references |
| [`refine`](skills/refine/SKILL.md) | skill | Ticket | Brings a ticket up to the definition of ready from what the code, decision records, epic and siblings already settle, splits one past the size line into ready backlog sub-issues, and un-parks loop parks | autopilot |  |
| [`retro`](skills/retro/SKILL.md) | skill | Setup | Monthly upkeep of capo's skills, agents and hooks |  | 2 scripts |
| [`review`](skills/review/SKILL.md) | skill | Review | Reviews the changes since a fixed point (commit, branch, tag, or merge-base) on Standards, Spec, Security and Contracts, verifies every finding, and for a teammate's PR builds a plain-words review doc and posts the review with its verdict | build, handle, pr, retro, ticket, christopher, furio, melfi, paulie, silvio | 2 references, 1 scripts |
| [`tdd`](skills/tdd/SKILL.md) | skill | Build | Test-driven development | build | 2 references |
| [`ticket`](skills/ticket/SKILL.md) | skill | Ticket | Context and deploy state of a tracker ticket (Jira, Linear or GitHub issue) | debug, handle, plan, verify, christopher, melfi | 1 references |
| [`today`](skills/today/SKILL.md) | skill | Day | Morning digest for the user | handle |  |
| [`verify`](skills/verify/SKILL.md) | skill | Verify | Verify a shipped ticket on its environments | debug, handle, ticket, harris |  |
| [`artie`](agents/artie.md) | agent | Ticket refiner | Decides whether a parked, under-specified or oversized ticket can be made ready from the code, decision records, epic and siblings, and returns the rewrite as patch operations or a split into pieces that each fit the definition of ready | autopilot, refine |  |
| [`christopher`](agents/christopher.md) | agent | Implementer | Implements one ticket in the worktree it is given and commits it for the loop's local epic branch, or opens its PR in workspace mode, or finishes an epic branch into one PR | autopilot |  |
| [`furio`](agents/furio.md) | agent | Security review | Read a diff for security defects it introduces, reopens or exposes | build, handle, review |  |
| [`harris`](agents/harris.md) | agent | Evidence | Settle one hypothesis about a production or staging problem with the cheapest evidence | debug, handle, review, verify, paulie |  |
| [`hesh`](agents/hesh.md) | agent | Ticket sizer | Judges one ticket against the definition of ready and returns a small JSON verdict (ready, too big, gaps, surfaces, model tier) | autopilot |  |
| [`melfi`](agents/melfi.md) | agent | Spec review | Check a diff against what was asked | build, handle, review |  |
| [`paulie`](agents/paulie.md) | agent | Skeptic | Adversarially verify one claim before it reaches the user or a teammate's PR | build, debug, handle, plan, review, furio |  |
| [`silvio`](agents/silvio.md) | agent | Standards review | Check a diff or a docs/plans/&lt;ticket>.md plan against the house rules, the project's accepted decision records and its documented standards (AGENTS.md, CLAUDE.md, CLAUDE.local.md, path-scoped .claude/rules, reviewer lessons, a review checklist) plus a fixed code-smell baseline | build, handle, plan, review |  |
<!-- index:end -->

## Where a file goes

| Folder | Holds | Lands in |
| --- | --- | --- |
| `skills/`, `agents/` | Capo's skills and subagents | `~/.claude/` with `install`, or the project's `.agents/skills/` and `.claude/agents/` with `sync` |
| `shared/` | References and scripts that two or more skills or agents use | `~/.claude/shared/`, or the project's `.agents/shared/` |
| `project/` | Hooks, the ticket loop, the ticket format and the cloud session script that `sync` copies; `templates/` that onboarding copies by hand | the project's `.agents/` |
| `user/` | The outbound gate and the cloud environment setup | this machine, set up by hand |
| `tools/` | The installer, the README index and their tests | nowhere; `bin/house-rules.mjs` is the entry point |
| `docs/` | Decision records | nowhere |

The paths are declared once, in [`tools/cli/install-map.mjs`](tools/cli/install-map.mjs) ([HR-0015](docs/decisions/0015-layout-by-destination.md)).

## Other ways to install

Use one per project: a project with a vendored copy and the plugin enabled loads every skill twice.

| Where | Command | What it does |
| --- | --- | --- |
| A project, committed | the `onboard` skill, or `node bin/house-rules.mjs sync --project=<project>` from a clone | Copies rules, skills, agents and hooks into the project, so CI, cloud sessions, colleagues, Codex and Cursor need nothing extra. A lock file keeps the copy honest. [The skill](skills/onboard/SKILL.md) lists every step |
| This machine, from a clone | `node bin/house-rules.mjs install --global` (`--dry-run` to preview) | Links every skill and agent into `~/.claude`; facts for repos you cannot commit to go in an untracked `CLAUDE.local.md` ([HR-0011](docs/decisions/0011-global-install-and-local-facts.md)) |
| All vendored projects | `node bin/house-rules.mjs status --root=<dir>` | Shows which are behind, have edited copies, or miss facts or hooks |
| Cloud sessions | [`user/cloud/README.md`](user/cloud/README.md) | An example environment and the per-project session hook |

## Opt-in hooks

The plugin turns on no hooks ([HR-0016](docs/decisions/0016-public-plugin-distribution.md)). `sync`
wires the project ones; to use any of them with the plugin, add them to `.claude/settings.json`
yourself.

| Hook | Event | Does |
| --- | --- | --- |
| [`outbound-gate.sh`](user/hooks/outbound-gate.sh) | `PreToolUse`, matcher `Bash`, in `~/.claude/settings.json` | Asks before any command that leaves the machine (push, PR, comment, deploy). Branch globs in `~/.config/outbound-gate/auto-branches` push and open draft PRs without asking |
| [`guard-bash.sh`](project/hooks/guard-bash.sh) | `PreToolUse`, matcher `Bash` | Blocks force pushes, pushes to the default branch, deploys and `rm -rf` outside the project |
| [`format-on-edit.sh`](project/hooks/format-on-edit.sh) | `PostToolUse`, matcher `Edit\|Write\|MultiEdit` | Runs the project's formatter (Biome) on the edited file |
| [`post-compact.sh`](project/hooks/post-compact.sh) | `SessionStart`, matcher `compact` | Puts the branch and ticket back into context after `/compact` |

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Agents working here start from [`AGENTS.md`](AGENTS.md).
Checks that skills fire when they should: `claude plugin eval .` runs the cases in [`evals/`](evals/).

## License

[MIT](LICENSE). Parts are adapted from other MIT-licensed skills; see [`NOTICE.md`](NOTICE.md).
