# capo reference

What the [README](../README.md) leaves out: where each rule lives, the other ways to install, the opt-in hooks, and the names skills and agents had before 2.0.

## Where a rule lives

| Looking for | File |
| --- | --- |
| What the agent prints in chat and when it stops | [`shared/references/output.md`](../shared/references/output.md) |
| How a tracker comment, PR body or review is written | [`shared/references/writing.md`](../shared/references/writing.md) |
| How a decision is put to you | [`shared/references/decisions.md`](../shared/references/decisions.md) |
| What needs approval before it leaves the machine | [`user/hooks/outbound-gate.jq`](../user/hooks/outbound-gate.jq) |
| What is blocked outright in a project (force push, deploys, `rm -rf` outside it) | [`project/hooks/guard-bash.sh`](../project/hooks/guard-bash.sh), and the deny rules in [`tools/cli/settings-permissions.mjs`](../tools/cli/settings-permissions.mjs) |
| Phases and gates of the ticket flow | [`skills/handle/SKILL.md`](../skills/handle/SKILL.md) |
| Coding rules, and the Project facts each project fills in (§9) | [`house-rules.md`](../house-rules.md) |
| Why a rule is what it is | [`docs/decisions/`](decisions/README.md) |
| Which folder a file belongs in | [`docs/conventions.md`](conventions.md) |

Search everything: `rg <words> skills agents shared project user house-rules.md`.

## Other ways to install

Use one per project: a project with a vendored copy and the plugin enabled loads every skill twice.

| Where | Command | What it does |
| --- | --- | --- |
| A project, committed | the `onboard` skill, or `node tools/cli/house-rules.mjs sync --project=<project>` from a clone | Copies rules, skills (all but `onboard` and `retro`, which only a machine gets, [HR-0030](decisions/0030-retro-is-a-machine-skill.md)), agents and hooks into the project, so CI, cloud sessions, colleagues, Codex and Cursor need nothing extra: it links `.claude/skills` and `.cursor/skills` to `.agents/skills`, writes Cursor's copies of the agents (read-only reviewers stay read-only) to `.cursor/agents`, and sets `capo@capo` to `false` ([HR-0042](decisions/0042-vendor-for-every-agent-tool.md)). In `.claude/settings.json` it adds the house hooks and the house `permissions.deny` rules, and replaces its own on every run; the project's other hooks and rules stay. A lock file keeps the copy honest and lists the deny rules `sync` wrote. [The skill](../skills/onboard/SKILL.md) lists every step |
| A project only its owner works in, with the plugin | `sync --plugin` (the lock remembers it; `sync --vendor` goes back) | The same, minus capo's skills and agents, which come from the plugin and update with each release; copies an earlier sync wrote are removed, the project's own skills stay. It enables `capo@capo` and its marketplace in `.claude/settings.json`. Cloud sessions load the plugin only from the owner's claude.ai account, not from repo settings ([HR-0040](decisions/0040-plugin-for-skills-sync-for-the-rest.md)) |
| This machine, from a clone | `node tools/cli/house-rules.mjs install --global` (`--dry-run` to preview) | Links every skill and agent into `~/.claude`; facts for repos you cannot commit to go in an untracked `CLAUDE.local.md` ([HR-0011](decisions/0011-global-install-and-local-facts.md)) |
| All vendored projects | `node tools/cli/house-rules.mjs status --root=<dir>` | Shows which are behind, have edited copies, or miss facts, hooks or house deny rules |
| Cloud sessions | [`user/cloud/README.md`](../user/cloud/README.md) | An example environment and the per-project session hook |

Without the plugin (a vendored or global install) the skills have no prefix: `/ticket ABC-123`. A built-in command with the same name (`/plan`) wins there; say it in plain words instead ("plan ABC-123").

## Opt-in hooks

The plugin turns on no hooks ([HR-0016](decisions/0016-public-plugin-distribution.md), [HR-0031](decisions/0031-one-plugin-for-the-directory.md)). `sync` wires the project ones; to use any of them with the plugin, add them to `.claude/settings.json` yourself.

| Hook | Event | Does |
| --- | --- | --- |
| [`outbound-gate.sh`](../user/hooks/outbound-gate.sh) | `PreToolUse`, matcher `Bash`, in `~/.claude/settings.json` | Asks before any command that leaves the machine (push, PR, comment, deploy, HTTP send). Branch globs in `~/.config/outbound-gate/auto-branches` push and open draft PRs without asking |
| [`guard-bash.sh`](../project/hooks/guard-bash.sh) | `PreToolUse`, matcher `Bash` | Blocks force pushes, pushes to the default branch, deploys, cluster and infrastructure changes (`kubectl`, `helm`, `terraform`, `tofu`, `terragrunt`, `gcloud`), `rm -rf` outside the project, and DROP/TRUNCATE run against a remote database |
| [`format-on-edit.sh`](../project/hooks/format-on-edit.sh) | `PostToolUse`, matcher `Edit\|Write\|MultiEdit` | Runs the formatter the project already has (Biome, Prettier, Ruff, RuboCop or Standard, swift-format) on the edited file |
| [`post-compact.sh`](../project/hooks/post-compact.sh) | `SessionStart`, matcher `compact` | Puts the branch and ticket back into context after `/compact` |

## Earlier names

Seven skills were renamed in 2.0 ([HR-0018](decisions/0018-plain-skill-names-and-job-labels.md)). The rest dropped only the `mr-` prefix: `handle` was `mr-work`, `autopilot` was `mr-ticket-loop`, `refine` was `mr-ticket-refine`, `omerta` was `mr-comments`, `decide` was `mr-decision`, `onboard` was `mr-onboard-project`.

| Now | In 1.0 | Before that |
| --- | --- | --- |
| `today` | `roundup` | `mr-triage` |
| `ticket` | `fetch` | `mr-ticket` |
| `plan` | `scout` | `mr-plan` |
| `debug` | `probe` | `mr-investigate` |
| `review` | `vet` | `mr-review` |
| `pr` | `deliver` | `mr-pr` |
| `ci` | `rescue` | `mr-fix-ci` |

Agents: `mr-standards` → `silvio`, `mr-sec` → `furio`, `mr-spec` → `melfi`, `mr-skeptic` → `paulie`, `mr-evidence` → `harris`, `mr-ticket-implementer` → `christopher`, `mr-ticket-refiner` → `artie`, `mr-ticket-triage` → `hesh`. The next `sync` or `install` removes the old copies.
