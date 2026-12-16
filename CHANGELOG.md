# Changelog

- - -

## 2.1.0 (2026-12-15)

- **Service map fact** ([HR-0020](docs/decisions/0020-service-map.md)): a project whose services
  do not share one cluster, log source or error tracker names a map file. `debug`, `verify`,
  `today`, `errors` and the evidence agent resolve a service to its row first
  (`shared/scripts/facts-route.sh`) and report what they could not see as not checked.
- **Six skills** ([HR-0023](docs/decisions/0023-six-skills-for-drift-contracts-alerts-and-infra.md)):
  `facts-check`, `impact`, `alerts`, `migration-check`, `infra-review`, `incident`. `onboard`
  offers a Service map draft and runs `facts-check` at the end.
- **Agents** ([HR-0021](docs/decisions/0021-agent-models-and-return-blocks.md)): `harris`, `melfi`
  and `silvio` run on the mid-tier model with a turn limit; `melfi` and `silvio` return a fixed
  block with an explicit `Findings: none`; `silvio` reports standards only. Reviewers are picked
  from `shared/scripts/diff-facts.sh`.
- **One plan per ticket across repos** ([HR-0022](docs/decisions/0022-one-plan-per-ticket-across-repos.md)):
  `plan-path.sh` honours `PLAN_ROOT` and a workspace folder; `plan`, `build` and `pr` work repo
  by repo, producer first.
- **`errors` drafts first** ([HR-0019](docs/decisions/0019-errors-skill-drafts-first.md)): it reads
  every error-tracker instance and files only with `file` or after a go.
- **Hooks:** `guard-bash.sh` also blocks `kubectl`, `helm`, `tofu`, `terragrunt` and `gcloud`
  mutations and refspec pushes to the default branch, and no longer blocks a search for SQL
  keywords; `format-on-edit.sh` knows prettier, ruff, rubocop and standard; the outbound gate
  lets `.env.example` files through; `post-compact.sh` detects the default branch.
- Fixed: `retro` counted every `capo:` skill and agent as never run; a broken link in `verify`.
- Trigger evals for every typed skill, and three cases for neighbouring skills.

## 2.0.0 (2026-12-11)

- **Renamed:** seven skills now carry the plain word for their job
  ([HR-0018](docs/decisions/0018-plain-skill-names-and-job-labels.md)): `fetch` → `ticket`,
  `scout` → `plan`, `probe` → `debug`, `vet` → `review`, `deliver` → `pr`, `rescue` → `ci`,
  `roundup` → `today`. `install` and `sync` remove the old copies.
- Every skill and agent description starts with a job label (`Review: ...`,
  `Security review: ...`), checked by the structure lint and shown as a Job column in the
  README index.
- Result tables show each agent with its role: `paulie (skeptic)`.
- README: the commands are grouped by job, with the crew each one sends.

## 1.0.1 (2026-12-10)

- Fixed: the security reference linked `NOTICE.md` by a relative path that does not exist in
  vendored projects; it now links the public file. The structure lint flags any link from
  `skills/` or `shared/` that leaves the files `sync` copies.

## 1.0.0 (2026-12-10)

First public release.

- Published as **capo**, installable as a Claude Code plugin from this repo's own marketplace
  (`/plugin install capo --marketplace MRdevX/capo`).
- 20 skills named for what they do (`/capo:handle`, `/capo:vet`, `/capo:deliver`, …) and 8
  agents named for a crew, for the ticket-to-PR workflow, the coding rules in
  `house-rules.md`, and decision records HR-0001 to HR-0017.
- `bin/house-rules.mjs` vendors the same files into a project (`sync`) or links them into
  `~/.claude` (`install --global`).
