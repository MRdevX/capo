---
name: verify
description: >-
  Verify: Verify a shipped ticket on its environments - prove the release is live, check the error
  tracker and logs for it, reproduce the acceptance criteria in a browser with screenshots and
  video, collect the evidence in one folder, and post a short plain-language report with the
  screenshots embedded in the ticket comment. Use when a ticket has been deployed, or the user
  asks to verify, QA, test on staging or production, monitor a release, or gather evidence that a
  ticket works.
argument-hint: "<ticket> [<environment>]"
---

Two uses. Which one applies depends only on whether the change is deployed; do the matching section and nothing else.

## Before a commit

The change is not deployed yet, for example when an instruction asks for `/verify` before a commit. The proof is the ticket's own checks, on this exact diff:

1. Name the checks it owes: what the ticket's gate lines, the plan or the caller's instructions ask for, else lint, typecheck and the tests of the workspaces the diff touches. Never add the full gate when the **Gate** Project fact says it runs on the PR.
2. A check counts when it passed in this session and nothing it covers was edited since. Do not run it again.
3. Run only a check that is missing or out of date. Red: fix it before the commit.
4. Say in one line which checks passed, then stop. No environments, browser, evidence folder or report, and do not open the reference below.

## A shipped ticket

A ticket that reached an environment, or a `/loop` that waits for it to: read [`references/shipped-ticket.md`](references/shipped-ticket.md) and follow it from step 1. It starts from `/ticket`, sends `harris` for the health of the release, and hands a failure to `/debug`.
