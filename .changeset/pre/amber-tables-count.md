---
'@opensaas/stack-cli': minor
---

Add `opensaas graph rules`, which builds the rules file `graph publish --rules` reads from a rule-coverage markdown table, so the file is generated rather than hand-edited

The table has a `## Every rule and its check` section with `| ADR | Rule | Class | Checked by |` rows and a `## Totals by class` section. A `Checked by` cell of a path in backticks becomes `{ file }`, ``ESLint `<id>` `` becomes `{ eslint }`, ``ESLint allow-list `<id>` except `a/**` `` becomes `{ eslint, appliesTo: 'exempted', exceptFiles }`, and a pattern row has no checks, since `graph publish` publishes the pattern itself, but must name a pattern with a module `patterns/<name>.ts`.

```bash
opensaas graph rules docs/adr/rule-coverage.md --write docs/adr/rules.json
opensaas graph rules docs/adr/rule-coverage.md --check docs/adr/rules.json
```

`--write` writes the rules file and recounts the totals table; `--check` exits 1 when either has drifted from the rows.
