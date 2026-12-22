---
'@opensaas/stack-core': minor
'@opensaas/stack-rag': minor
---

Keep large fields out of default MCP results, and stop denied searches paying for an embedding

A generated MCP query no longer returns an `embedding()` unless `fields` names it, and the tool description says so. Any field can do the same:

```ts
body: text({ mcp: { defaultField: false } })
```

`nearest()` accepts a function in place of the vector. It runs only once the search is allowed, and `semanticSearch` and the `semantic_search_*` tools now use it:

```ts
await context.db.Article.nearest('contentEmbedding', () => provider.embed(query), { limit: 5 })
```

MCP `take` and `skip` accept whole numbers from 0 and refuse anything else by name. Two lists whose search tools would share a name are refused with both lists named.
