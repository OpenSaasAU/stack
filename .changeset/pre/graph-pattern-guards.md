---
'@opensaas/stack-cli': minor
---

A graph pattern's `query` can return `guards`, the modules it guards, and `opensaas graph publish` sends them with each pattern along with every package edge that reaches one:

```ts
export function query(graph: GraphQuery): PatternResult {
  return { exemplars, violations, guards: [{ packageScope: '@sentry' }] }
}
```
