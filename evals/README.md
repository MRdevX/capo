# Trigger evals

Checks that each skill's `description` makes it fire when it should and stay quiet when it should
not. Run them before and after rewording a description:

```bash
claude plugin eval .
```

One folder per case: `prompt.md` is what the user says, `graders/` says what must happen.

| Prefix | Passes when |
| --- | --- |
| `fires-<skill>` | the prompt starts that skill |
| `pick-<a>-not-<b>` | the prompt starts `a`, not its neighbour `b` |
| `quiet-<topic>` | a plain request starts none of capo's skills |

A new skill gets a `fires-` case; a skill that is easy to confuse with another gets a `pick-` pair.
