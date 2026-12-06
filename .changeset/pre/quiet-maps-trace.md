---
'@opensaas/stack-cli': minor
---

Add `opensaas graph index` and `opensaas graph run`

`graph index` writes a deterministic JSON module and import graph of a repository: one node per source file (package, `'use client'`/`'use server'` directive, runtime exports) and one edge per runtime import, resolved as local, tsconfig alias, workspace (`dist` mapped back to `src`), builtin, package or unresolved. Type-only imports are not edges. `graph run` runs pattern modules over that graph, prints each violation with its import chain, and exits 1 when any pattern has one. Neither command needs an `opensaas.config.ts`, a generated bundle or a database.

```bash
opensaas graph index . --out graph.json
opensaas graph run graph.json patterns/
```

A pattern is a module exporting `name`, `description` and `query`. Its types come from `@opensaas/stack-cli/graph`, imported type-only. Files in a patterns directory that export no `name` and `query` are skipped as helpers.

```typescript
import type { GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'

export const name = 'server-actions-in-lib'
export const description = "Every 'use server' module lives under lib/"

export function query(graph: GraphQuery): PatternResult {
  const actions = graph.nodes.filter((node) => node.directive === 'server')
  return {
    exemplars: actions.filter((n) => n.path.includes('/lib/')).map((n) => n.path),
    violations: actions
      .filter((n) => !n.path.includes('/lib/'))
      .map((n) => ({ file: n.path, chain: [n.path], reason: 'outside lib/' })),
  }
}
```
