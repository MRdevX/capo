---
max_turns: 2
runs: 2
allowed_tools: [Read, Glob, Grep, Skill]
---

This branch adds a migration that puts a NOT NULL column and a new index on the orders table. Is the migration safe to run on production or will it lock the table?
