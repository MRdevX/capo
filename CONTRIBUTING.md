# Contributing

Issues and pull requests are welcome. These are one person's working rules, so a change that
makes them more general is easier to accept than one that swaps one opinion for another.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) (how this repo is laid out and checked) and
  [`docs/conventions.md`](docs/conventions.md) (the shape of a skill, agent or script).
- A change to more than wording needs a decision record in [`docs/decisions/`](docs/decisions/README.md).
  Accepted records are not edited; a new one supersedes them.
- A skill's `description` decides when it fires. Rewording one is a behaviour change: run
  `claude plugin eval .` before and after.
- Nothing project- or company-specific: no product, team, customer or ticket names. The example
  ticket id is `ABC-123`.

## Making the change

1. Fork, branch, edit.
2. A new or renamed skill or agent: `node tools/cli/index.mjs --write` regenerates the README index.
3. `npm run check` (tests, the structure lint, shellcheck, script self-tests). CI runs the same,
   plus `claude plugin validate`.
4. Open a pull request: a one-line conventional title (`<type>(<scope>): <subject>`), and a body
   that says what behaviour changes and how you tested it.

## Releases

Nobody bumps a version or edits `CHANGELOG.md` by hand ([HR-0024](docs/decisions/0024-releases-from-conventional-commits.md)).
A merge to `main` makes one version commit from the conventional commits since the last one
(`feat` is a minor, a breaking change a major, anything else a patch), writes the changelog
entry and rolls one draft release. Publishing the draft is the release.

## Trying your change

Load your checkout as a plugin for one session:

```bash
claude --plugin-dir /path/to/house-rules
```

To see what a project receives, `node tools/cli/house-rules.mjs sync --project=<scratch folder>`.
