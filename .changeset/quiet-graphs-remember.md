---
'@opensaas/stack-cli': minor
---

`opensaas graph index` records type-only imports, and every edge says whether it is `typeOnly`

`import type`, inline `type` specifiers, `export type` and `import type x = require()` are now edges with `typeOnly: true`. A statement that mixes both gives a runtime edge and a type-only edge.

A pattern's `graph.edges` and `graph.edgesFrom(file)` still hold runtime imports only, so existing patterns report the same results. Read `graph.allEdges` or `graph.allEdgesFrom(file)` to see type-only imports too:

```ts
const importers = graph.allEdges.filter((edge) => edge.names.includes('getContext'))
const atRuntime = importers.filter((edge) => !edge.typeOnly)
```

`graph publish` leaves type-only edges out for now.
