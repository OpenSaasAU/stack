---
'@opensaas/stack-cli': minor
'create-opensaas-app': patch
---

Add `opensaas graph publish <graph> <patterns>`, which runs the patterns like `graph run` and POSTs the results as JSON to a results store with `Authorization: Bearer <token>`. Violations alone do not fail it; a missing URL or token, a failed request or a non-2xx answer exits 1 with the status and body.

The URL comes from `--url`, else `OPENSAAS_GRAPH_PUBLISH_URL`, and the token from `--token`, else `OPENSAAS_GRAPH_PUBLISH_TOKEN`; a flag wins over its variable. Prefer the variable for the token in CI, since a flag can show in logs and process lists. The repository comes from `--repository owner/name`, else `GITHUB_REPOSITORY`, and the commit from `GITHUB_SHA`, else `git rev-parse HEAD`.

```yaml
- run: pnpm dlx @opensaas/stack-cli graph index . --out graph.json
- run: pnpm dlx @opensaas/stack-cli graph publish graph.json patterns
  env:
    OPENSAAS_GRAPH_PUBLISH_URL: ${{ vars.OPENSAAS_GRAPH_PUBLISH_URL }}
    OPENSAAS_GRAPH_PUBLISH_TOKEN: ${{ secrets.OPENSAAS_GRAPH_PUBLISH_TOKEN }}
```

The payload type, `GraphPublishPayload`, is exported from `@opensaas/stack-cli/graph`:

```json
{
  "repository": "owner/name",
  "commit": "<sha>",
  "patterns": [
    {
      "name": "client-server",
      "description": "…",
      "exemplars": ["path/a.ts"],
      "violations": [{ "file": "path/b.ts", "chain": ["path/b.ts", "path/c.ts"], "reason": "…" }]
    }
  ]
}
```
