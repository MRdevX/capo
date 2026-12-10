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
`/plugin install capo@capo`. Skills appear as `/capo:handle`, `/capo:vet`
and so on.

**Needs:** `git`, [`gh`](https://cli.github.com) signed in, `jq`, `python3`, Node 20 or later.
**Optional:** `semgrep` (security scan), `LINEAR_API_KEY` or the Linear MCP for Linear, Atlassian's
`acli` for Jira, and an error tracker or logs CLI for production checks.

**Then, once per project:** run `/capo:onboard`. It writes a **Project facts**
table into `AGENTS.md` (your gate command, tracker, PR conventions, where slices live) and
copies the rules file so every session loads it. Skills work without it, inferring what they
can, but they are sharper with it.

## Use it

These are all you type. Each name says what it does, so `/capo:handle ABC-123` reads as
"handle ticket ABC-123". The other skills and the crew are called by these.

| Say | It does | It stops for you at |
| --- | --- | --- |
| `/capo:roundup` | Rounds up your day: your tickets, PRs waiting for you, CI, new errors | nothing; read-only |
| `/capo:fetch ABC-123` | Fetches a ticket: what it says, its PRs, what is actually deployed | nothing; read-only until it posts |
| `/capo:handle ABC-123` | Handles one ticket from start to PR (small ticket: add `quick`) | the plan, the green build, anything leaving the machine |
| `/capo:scout ABC-123`, then `/capo:build` | Scouts the code and writes the plan; then builds it test-first | the plan; the green build |
| `/capo:probe <symptom>` | Probes why something is broken, evidence first | the confirmed cause |
| `/capo:vet <branch or PR>` | Vets a change or a teammate's PR on four axes | posting the review (a teammate's PR only) |
| `/capo:deliver` | Delivers the work: commit, push, open the PR | each command that leaves the machine |
| `/capo:rescue <pr>` | Rescues a red CI build (add `fix` to apply the fix) | the diagnosis, unless asked to fix |
| `/capo:verify ABC-123` | Verifies a shipped ticket: proves it is live and works, with screenshots | posting the report |
| `/capo:autopilot [epic]` | Works a queue of tickets unattended | the final PR |

Without the plugin (a vendored or global install) the same names work without the prefix:
`/fetch ABC-123`.

### The crew

The agents the skills send out, each named for a character whose job it echoes. You never call
them yourself, and each one's description says its job in plain words.

| Agent | Why the name | Its job | Sent by |
| --- | --- | --- | --- |
| `silvio` | The consigliere, keeper of protocol | Checks a diff or plan against the house rules, decision records and repo standards | `handle`, `vet`, `build`, `scout` |
| `furio` | The bodyguard | Security read of the diff | `vet`, `build`, `handle` |
| `melfi` | "Is that what you really asked for?" | Checks the diff against what was asked: missing, partial, extra | `vet`, `handle`, `build` |
| `paulie` | Trusts nobody | Tries to refute every claim before you see it | `vet`, `probe`, `handle`, `scout`, `build` |
| `harris` | The agent who builds the case | Finds the cheapest evidence for one hypothesis | `probe`, `verify`, `handle`, `vet` |
| `christopher` | Does the jobs | Implements one ticket in the queue | `autopilot` |
| `artie` | The chef, refines until it is right | Rewrites or splits a ticket until it is ready | `autopilot`, `refine` |
| `hesh` | Sizes up a deal fast | Quick check: is the ticket ready, too big | `autopilot` |

### Coming from the `mr-` names

| Was | Now | Was | Now |
| --- | --- | --- | --- |
| `mr-triage` | `roundup` | `mr-tdd` | `tdd` |
| `mr-ticket` | `fetch` | `mr-ticket-loop` | `autopilot` |
| `mr-work` | `handle` | `mr-ticket-refine` | `refine` |
| `mr-plan` | `scout` | `mr-errors` | `errors` |
| `mr-build` | `build` | `mr-grill` | `grill` |
| `mr-investigate` | `probe` | `mr-cleanup` | `cleanup` |
| `mr-review` | `vet` | `mr-comments` | `omerta` |
| `mr-pr` | `deliver` | `mr-decision` | `decide` |
| `mr-fix-ci` | `rescue` | `mr-onboard-project` | `onboard` |
| `mr-verify` | `verify` | `mr-retro` | `retro` |

Agents: `mr-standards` → `silvio`, `mr-sec` → `furio`, `mr-spec` → `melfi`, `mr-skeptic` →
`paulie`, `mr-evidence` → `harris`, `mr-ticket-implementer` → `christopher`, `mr-ticket-refiner` →
`artie`, `mr-ticket-triage` → `hesh`. The next `sync` removes the old copies from a project.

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
| Name | Kind | What it does | Mentioned by | Bundled |
| --- | --- | --- | --- | --- |
| [`autopilot`](skills/autopilot/SKILL.md) | skill | Drains an epic, a Linear project, or the agent-ready queue unattended | onboard, refine |  |
| [`build`](skills/build/SKILL.md) | skill | Implement a planned ticket from docs/plans/&lt;ticket>.md in a loop | handle, scout, vet, furio |  |
| [`cleanup`](skills/cleanup/SKILL.md) | skill | Boy-scout refactoring to the house rules | autopilot, christopher |  |
| [`decide`](skills/decide/SKILL.md) | skill | Reads and writes decision records (DR-NNNN) in docs/decisions |  |  |
| [`deliver`](skills/deliver/SKILL.md) | skill | Writes the pull request title and body in the house format (overview, before/after change table, breaking changes, affected endpoints, how to test, plus the project's extra sections), commits and pushes the branch, opens the PR as a draft, and answers or addresses review comments on the user's own PR | build, handle, onboard, vet, christopher | 1 references |
| [`errors`](skills/errors/SKILL.md) | skill | Triages production errors | roundup |  |
| [`fetch`](skills/fetch/SKILL.md) | skill | Context and deploy state of a tracker ticket (Jira, Linear or GitHub issue) | handle, probe, scout, verify, melfi | 1 references |
| [`grill`](skills/grill/SKILL.md) | skill | Grill the user relentlessly about a plan, decision, or idea | handle, scout |  |
| [`handle`](skills/handle/SKILL.md) | skill | Lead a ticket (ABC-123) end to end in this session | build, fetch, vet, harris, melfi, paulie, silvio |  |
| [`omerta`](skills/omerta/SKILL.md) | skill | The house comment bar | cleanup, vet |  |
| [`onboard`](skills/onboard/SKILL.md) | skill | Sets up a new or existing repo for the house rules | autopilot |  |
| [`probe`](skills/probe/SKILL.md) | skill | Evidence loop for a production or staging problem | fetch, handle, verify, harris, paulie |  |
| [`refine`](skills/refine/SKILL.md) | skill | Brings a ticket up to the definition of ready from what the code, decision records, epic and siblings already settle, splits one past the size line into ready backlog sub-issues, and un-parks loop parks | autopilot |  |
| [`rescue`](skills/rescue/SKILL.md) | skill | Finds why CI failed on a PR or branch | handle |  |
| [`retro`](skills/retro/SKILL.md) | skill | Monthly upkeep of capo's skills, agents and hooks |  | 2 scripts |
| [`roundup`](skills/roundup/SKILL.md) | skill | Morning digest for the user | handle |  |
| [`scout`](skills/scout/SKILL.md) | skill | Plan a ticket (ABC-123) before any code is written | build, fetch, handle, probe |  |
| [`tdd`](skills/tdd/SKILL.md) | skill | Test-driven development | build | 2 references |
| [`verify`](skills/verify/SKILL.md) | skill | Verify a shipped ticket on its environments | fetch, handle, probe, harris |  |
| [`vet`](skills/vet/SKILL.md) | skill | Reviews the changes since a fixed point (commit, branch, tag, or merge-base) on Standards, Spec, Security and Contracts, verifies every finding, and for a teammate's PR builds a plain-words review doc and posts the review with its verdict | build, deliver, fetch, handle, retro, christopher, furio, melfi, paulie, silvio | 2 references, 1 scripts |
| [`artie`](agents/artie.md) | agent | Decides whether a parked, under-specified or oversized ticket can be made ready from the code, decision records, epic and siblings, and returns the rewrite as patch operations or a split into pieces that each fit the definition of ready | autopilot, refine |  |
| [`christopher`](agents/christopher.md) | agent | Implements one ticket in the worktree it is given and commits it for the loop's local epic branch, or opens its PR in workspace mode, or finishes an epic branch into one PR | autopilot |  |
| [`furio`](agents/furio.md) | agent | Read a diff for security defects it introduces, reopens or exposes | build, handle, vet |  |
| [`harris`](agents/harris.md) | agent | Settle one hypothesis about a production or staging problem with the cheapest evidence | handle, probe, verify, vet, paulie |  |
| [`hesh`](agents/hesh.md) | agent | Judges one ticket against the definition of ready and returns a small JSON verdict (ready, too big, gaps, surfaces, model tier) | autopilot |  |
| [`melfi`](agents/melfi.md) | agent | Check a diff against what was asked | build, handle, vet |  |
| [`paulie`](agents/paulie.md) | agent | Adversarially verify one claim before it reaches the user or a teammate's PR | build, handle, probe, scout, vet, furio |  |
| [`silvio`](agents/silvio.md) | agent | Check a diff or a docs/plans/&lt;ticket>.md plan against the house rules, the project's accepted decision records and its documented standards (AGENTS.md, CLAUDE.md, CLAUDE.local.md, path-scoped .claude/rules, reviewer lessons, a review checklist) plus a fixed code-smell baseline | build, handle, scout, vet |  |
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
