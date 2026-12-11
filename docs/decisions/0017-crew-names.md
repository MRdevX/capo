---
id: 0017
title: Skills are named for their jobs, agents for a crew
issues: []
status: accepted
date: 2026-12-10
supersedes: [HR-0008]
superseded_by: [HR-0018]  # the skill-name map only; agent names and the clarity-first rule stand
related: [HR-0015, HR-0016]
areas: [tooling]
---

# HR-0017: Skills are named for their jobs, agents for a crew

> The plugin is capo: it runs a crew and answers to you. A skill's name is the plain word for
> its job, in the crew's voice where one is just as clear (`/capo:handle ABC-123` takes a
> ticket to a PR, `/capo:vet` reviews, `/capo:omerta` keeps code free of needless comments).
> An agent's name is a crew character whose role echoes its job (`furio` the bodyguard does
> security, `paulie` trusts nobody and refutes findings). The `mr-` prefix is gone. `install`
> and `sync` still treat `mr-*` and `house-*` names as theirs, so old copies and links are
> removed. This supersedes only the naming half of HR-0008; the rules still load from each
> project's vendored copy.

## Context

- HR-0008 named everything `mr-<name>` after the owner, so a session could tell which skills
  were his. As a public plugin the namespace already does that (`/capo:...`), and
  `/capo:mr-work` repeats the owner's initials to strangers.
- Ten commands are typed by people (the README "Use it" table); the other ten skills and all
  eight agents are reached through them. The typed ten have to be guessable from the name.
  Agents are never typed, so their names can carry the theme.
- The installer and the README index found their own skills by the `mr-` prefix; nothing else
  depended on it.

## Decision

- **Skills: clarity first, then the theme.** A name stays only if someone who has never seen
  the plugin could guess the job from it. Never a word that means something else to a
  developer (`run`, `train`), and never a Claude Code built-in command (`plan`, `review`,
  `init`), since vendored skills have no namespace. The map: triage `roundup`, ticket `fetch`,
  errors `errors`, investigate `probe`, grill `grill`, plan `scout`, work `handle`, build
  `build`, tdd `tdd`, review `vet`, pr `deliver`, verify `verify`, fix-ci `rescue`,
  ticket-loop `autopilot`, ticket-refine `refine`, cleanup `cleanup`, comments `omerta`,
  decision `decide`, onboard-project `onboard`, retro `retro`.
- **No two typed commands share a meaning.** `fetch` brings a ticket in, `deliver` sends the PR
  out; `errors` lists what is broken, `probe` finds why, `rescue` is about CI; `roundup` is the
  whole day, `verify` one shipped ticket.
- **Agents: a crew character whose role echoes the job,** first names only. standards `silvio`
  (the consigliere, keeper of protocol), sec `furio` (the bodyguard), spec `melfi` ("is that
  what you really asked for?"), skeptic `paulie` (trusts nobody), evidence `harris` (the agent
  who builds the case), ticket-implementer `christopher` (does the jobs), ticket-refiner
  `artie` (the chef, refines until it is right), ticket-triage `hesh` (sizes up a deal fast).
  Each agent's description starts with its job in plain words, and the README lists every
  agent with its job, so no one needs the reference to use them.
- **Ownership comes from the source folders.** `install` and `sync` own every skill and agent
  in `skills/` and `agents/`, plus any name starting with a legacy prefix in
  `tools/cli/install-map.mjs` (`mr-`, `house-`), which they remove.

## Consequences

- **Gains:** commands read as what they do; agents get short, memorable names in one set; no
  owner initials in a public plugin.
- **Costs:** every project that vendors the skills gets one sync PR, and anyone used to
  `/mr-work` relearns ten commands (the README keeps an old → new table). An agent's name says
  nothing about its job without the README table or its description.
- **Accepted risks:** a vendored project with its own skill called, say, `fetch` collides on
  sync: `sync` overwrites the same-named file and reports it as updated, so the clash shows in
  the sync PR's diff, and the project renames its own skill. Character first names borrow
  from a TV show; the plugin uses no show title, full names or brand marks.

## Alternatives considered

| Option | Why not |
| ------ | ------- |
| Keep `mr-*` (HR-0016 first said so) | Owner initials in every command of a public plugin, and they say nothing about the job |
| Dog commands for skills, breeds for agents (`collie`) | `collie` was already used by several Claude Code tools; several dog words (`pounce`, `walkies`, `patrol`, `howl`) could not be guessed |
| Mob words for every skill (`sitdown`, `rat`) | Fun, but the typed commands could no longer be guessed |
| Plain verbs everywhere (`review`, `plan`, `pr`) | Collide with built-in commands in vendored projects |

## Implementation

- `skills/*/`, `agents/*.md` renamed; references rewritten
- `tools/cli/install-map.mjs` (`legacyPrefixes`), `tools/cli/house-rules.mjs`, `tools/cli/index.mjs`
- `tools/lint/structure.mjs` (placeholder rule), `evals/`, `README.md`

## Revisit when

- A new skill has no clear crew word: name it plainly rather than force the theme.
- The rights holder of the show objects to the character names.
