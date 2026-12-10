# Changelog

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
