---
'@opensaas/stack-cli': minor
---

`opensaas graph publish` takes `--rules <file>` and sends the repository's rules beside its pattern results, each with the files it applies to.

The rules file is a JSON array, one entry per rule:

```json
[
  {
    "adr": "ADR-0088",
    "rule": "No code comments",
    "class": "lint-test",
    "checks": [{ "eslint": "local/no-comments" }, { "file": "scripts/check-comments.test.ts" }]
  }
]
```

```bash
opensaas graph publish graph.json patterns --rules rules.json
```

The payload gains `rules: [{ adr, rule, class, checkedBy, appliesTo }]`. `checkedBy` is the checks written out (`eslint:local/no-comments, file:scripts/check-comments.test.ts`). `appliesTo` is worked out from the checks: an `{ eslint: id }` check takes the indexed files of every ESLint flat config block that enables the id, minus its ignores and the files of any later block that sets it to `off`; a `{ file: path }` check takes the repository files that test or script imports in the graph, one hop. Each rule's `appliesTo` is sorted, with a directory written as `dir/` when every indexed file under it is covered.

The ESLint config comes from `--eslint-config <file>`, else `eslint.config.js`, `.mjs` or `.cjs` in the working directory, and is imported only when a rule has an ESLint check. `eslint.config.ts` is not supported.

A malformed rules file fails the publish before anything is sent, naming the entry and the field. A rules file of `[]` sends `rules: []`, replacing the store's rules with none, and prints a warning to stderr naming the file. Without `--rules` the payload has no `rules` key, so the store keeps the rules it has. `GraphPublishRule` and the rules-file types are exported from `@opensaas/stack-cli/graph`.
