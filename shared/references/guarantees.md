# Guarantees in guides

A guarantee is one behaviour a guide promises, tied to the test that proves it.

**When it applies:** only when the **Guarantees** row in the project's Project facts is set. It names the guides that carry these tables. With no fact, or `none`, nothing on this page applies.

**No backfill:** a guide gets rows when a ticket (say `#123`) touches its feature, not before.

## The table

It sits in the guide, under this heading:

```markdown
## Guarantees

| Id | Guarantee | Proof |
| -- | --------- | ----- |
| `AREA-1` | One observable behaviour, in one sentence | `path/to/feature.test.ts` |
```

| Column | Holds |
| --- | --- |
| Id | The guide's area in capitals, a hyphen and a number (`AREA-1`) |
| Guarantee | Behaviour a user or caller can observe, not how it is implemented |
| Proof | The path of the test file that proves the row, relative to the repo root |

**Ids** are never reused and never renumbered. A guarantee that no longer holds is removed with its row.
