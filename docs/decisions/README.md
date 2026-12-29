# Decision records

Why the house rules are what they are. Each project keeps its own records for its own choices;
these cover the rules every project shares.

Records are immutable once `accepted`. To change one, write a new record that supersedes it.
Template: [`project/templates/decision-record.md`](../../project/templates/decision-record.md). Skill:
`decide`.

| ID | Decision | Status | Date |
| -- | -------- | ------ | ---- |
| [HR-0001](0001-own-repo-vendored-into-projects.md) | House rules live in their own repo and are vendored into each project | `accepted` | 2026-10-13 |
| [HR-0002](0002-no-comments-by-default.md) | Code carries no comments by default | `accepted` | 2026-10-13 |
| [HR-0003](0003-vertical-slices-with-ddd-inside.md) | Organise by vertical slice, with tactical DDD inside each slice | `accepted` | 2026-10-13 |
| [HR-0004](0004-pull-request-format.md) | One pull request format | `accepted` | 2026-10-13 |
| [HR-0005](0005-one-line-commit-messages.md) | Commit messages are one conventional line with no body or attribution | `accepted` | 2026-10-13 |
| [HR-0006](0006-reuse-local-resources-and-clean-up.md) | Reuse shared local resources and clean up what a change creates | `accepted` | 2026-11-15 |
| [HR-0007](0007-cloud-sessions.md) | One shared cloud environment, and a vendored session hook in each project | `accepted` | 2026-11-15 |
| [HR-0008](0008-mr-skills-and-project-scoped-rules.md) | Name owned skills mr-, and load the rules only from each project's vendored copy | `accepted`; naming superseded by HR-0017 | 2026-11-16 |
| [HR-0009](0009-shared-ticket-loop.md) | Ship the ticket loop from house-rules, configured per project for Linear or GitHub issues | `accepted` | 2026-11-16 |
| [HR-0010](0010-house-hooks.md) | Ship a Bash guard, format on edit, and post-compaction context as project hooks | `accepted` | 2026-11-19 |
| [HR-0011](0011-global-install-and-local-facts.md) | Install every skill globally where projects cannot vendor them, and keep owner details in local facts | `accepted` | 2026-11-28 |
| [HR-0012](0012-two-trackers-routed-by-id-shape.md) | A project may enable Linear and GitHub issues together, and the id's shape routes each call | `accepted` | 2026-12-01 |
| [HR-0013](0013-file-names-carry-subject-and-role.md) | File names carry their subject and role, and legacy files are renamed only when a task touches them | `accepted` | 2026-12-03 |
| [HR-0014](0014-security-pass.md) | Every change gets a security scan, and a security read when it touches a security surface | `accepted` | 2026-12-10 |
| [HR-0015](0015-layout-by-destination.md) | The repo is laid out by where each file lands, shared files have one home, and the installer reads one map | `accepted`; entry point superseded by HR-0028 | 2026-12-10 |
| [HR-0016](0016-public-plugin-distribution.md) | Publish the repo as capo, under MIT, as a Claude Code plugin and marketplace beside sync | `accepted` | 2026-12-10 |
| [HR-0017](0017-crew-names.md) | Skills are named for their jobs, agents for a crew | `accepted`; skill names superseded by HR-0018 | 2026-12-10 |
| [HR-0018](0018-plain-skill-names-and-job-labels.md) | Typed skills get the plain word for their job, and every description starts with a job label | `accepted` | 2026-12-11 |
| [HR-0019](0019-errors-skill-drafts-first.md) | The errors skill reads every error-tracker instance from the facts and drafts before it files | `accepted` | 2026-12-15 |
| [HR-0020](0020-service-map.md) | A Service map fact says where each service runs and where to look for it | `accepted` | 2026-12-15 |
| [HR-0021](0021-agent-models-and-return-blocks.md) | Evidence, spec and standards agents run on the mid-tier model, and every review agent returns a fixed block | `accepted` | 2026-12-15 |
| [HR-0022](0022-one-plan-per-ticket-across-repos.md) | A ticket has one plan wherever its repos live, and lands producer before consumer | `accepted` | 2026-12-15 |
| [HR-0023](0023-six-skills-for-drift-contracts-alerts-and-infra.md) | Six skills for facts drift, consumer contracts, security alerts, migrations, infrastructure and incidents | `accepted` | 2026-12-15 |
| [HR-0024](0024-releases-from-conventional-commits.md) | Versions, the changelog and the draft release come from conventional commits on every merge | `superseded` by [HR-0039](0039-publish-release-on-every-merge.md) | 2026-12-16 |
| [HR-0025](0025-investigator-and-loop-decisions.md) | An investigator researches every open decision, and the loop may take its recommendation only when told to | `accepted` | 2026-12-17 |
| [HR-0026](0026-native-deny-rules-before-the-bash-guard.md) | Add native deny rules in front of the Bash guard, and keep the guard for every form a rule cannot match | `accepted` | 2026-12-20 |
| [HR-0027](0027-contract-check-uses-buf-and-oasdiff-when-installed.md) | contract-check uses buf and oasdiff when they are installed, and its own parser otherwise | `proposed` | 2026-12-20 |
| [HR-0028](0028-no-top-level-bin-in-the-plugin.md) | Run the CLI from tools/cli, with no top-level bin folder, so claude.ai and Cowork can install the plugin | `accepted` | 2026-12-20 |
| [HR-0029](0029-facts-check-runs-on-node.md) | Run facts-check on Node, split into one module per check | `accepted` | 2026-12-20 |
| [HR-0030](0030-retro-is-a-machine-skill.md) | Keep retro out of projects, as a skill only a machine install gets | `accepted` | 2026-12-20 |
| [HR-0031](0031-one-plugin-for-the-directory.md) | List one plugin in the plugin directory, the same one the marketplace serves, with no lite copy | `accepted` | 2026-12-20 |
| [HR-0032](0032-verified-before-the-directory.md) | Get the publishing organization Verified before submitting to the plugin directory, and appeal what the guard needs | `accepted` | 2026-12-20 |
| [HR-0033](0033-loop-proves-it-can-commit-and-push.md) | The loop proves it can sign and push before it claims a ticket, and waits instead of committing unsigned | `accepted` | 2026-12-23 |
| [HR-0034](0034-lessons-go-into-tests-and-rules.md) | A ticket's lesson goes into a test or a project rule, debugging starts from a repeatable check, and a self review loads only its own steps | `accepted` | 2026-12-23 |
| [HR-0035](0035-epic-pr-opens-with-the-first-ticket.md) | The epic PR opens as a draft with the first ticket, grows with each one, and has its review comments answered between tickets | `accepted` | 2026-12-23 |
| [HR-0036](0036-tickets-run-quick-checks.md) | Epic tickets run quick checks when the PR runs the full gate, and the loop fixes a red PR before the next ticket | `accepted`; Finish's local gate superseded by HR-0050 | 2026-12-23 |
| [HR-0037](0037-javascript-line-coverage-floors.md) | Hold each JavaScript area to a line-coverage floor that only rises, up to 95 | `accepted` | 2026-12-24 |
| [HR-0038](0038-python-statement-coverage-floor.md) | Hold Python to a statement-coverage floor that only rises, up to 95 | `accepted` | 2026-12-24 |
| [HR-0039](0039-publish-release-on-every-merge.md) | Publish the GitHub release for the version that lands on every merge | `accepted` | 2026-12-24 |
| [HR-0040](0040-plugin-for-skills-sync-for-the-rest.md) | A project can take capo's skills from the plugin and only the rules, hooks and loop from sync | `accepted` | 2026-12-24 |
| [HR-0041](0041-shared-links-skills-by-url.md) | Shared files link a skill by its public URL, so they work in a project without skills | `accepted` | 2026-12-24 |
| [HR-0042](0042-vendor-for-every-agent-tool.md) | Vendor capo into every shared project and give Cursor its own agent copies | `accepted` | 2026-12-24 |
| [HR-0043](0043-workstation-runners-first.md) | Run private CI on the workstation first, with a routed hosted fallback, and never self-host public CI | `accepted` | 2026-12-24 |
| [HR-0044](0044-maintenance-pass.md) | A maintain skill runs the maintenance pass, and a maintainer agent makes each fix | `proposed` | 2026-12-24 |
| [HR-0045](0045-update-automation-in-three-tiers.md) | A bot raises direct bumps, the maintenance pass fixes what it cannot, and every bot pull request is checked without a person's access | `proposed` | 2026-12-25 |
| [HR-0046](0046-loop-spec-check.md) | The loop checks every ticket against its Acceptance with the spec reviewer before it lands | `accepted` | 2026-12-26 |
| [HR-0047](0047-guarantees-in-guides.md) | A project may keep guarantees in its guides, each with an id and the test that proves it | `accepted` | 2026-12-26 |
| [HR-0048](0048-this-repo-runs-its-own-loop.md) | This repo runs its own ticket loop through links into project/ | `accepted` | 2026-12-26 |
| [HR-0049](0049-project-status-follows-labels.md) | This repo's project Status follows the loop's state labels through a workflow | `proposed` | 2026-12-26 |
| [HR-0050](0050-full-gate-runs-once-the-pr-is-ready.md) | The full gate runs once, when the PR is marked ready, and nothing before it repeats that work | `accepted` | 2026-12-29 |

Cite these as **HR-NNNN** so they never collide with a project's own **DR-NNNN**.
