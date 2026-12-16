---
'@opensaas/stack-cli': minor
'create-opensaas-app': patch
---

Add `opensaas graph diff <base> <head> <patterns>`, which runs one set of patterns over two graphs and prints, as markdown for a pull request comment, only the violations the head adds. Violations do not fail it.

```bash
opensaas graph index . --out head.json
git checkout --detach "$BASE_SHA" && opensaas graph index . --out base.json
opensaas graph diff base.json head.json patterns/ --out comment.md
```

The first line is `<!-- opensaas-graph-diff -->`, so a workflow can find and update its own comment. A violation counts as new when no violation of the same pattern on the base has the same file and reason.
