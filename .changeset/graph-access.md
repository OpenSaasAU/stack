---
'@opensaas/stack-core': patch
'@opensaas/stack-cli': minor
---

Add `opensaas graph access`, which writes what each kind of person can do on every list, and `opensaas graph publish --access`, which sends it

List your app's kinds of people in a module, then run the command where `opensaas.config.ts` is. It runs the access rules without a database:

```typescript
import type { AccessPerson } from '@opensaas/stack-cli/graph'

const people: AccessPerson[] = [
  { name: 'Member', description: 'Signed in', session: { userId: '<me>' } },
  { name: 'Visitor', description: 'Signed out', session: null },
]

export default people
```

```bash
opensaas graph access access-people.ts --out access.json
opensaas graph publish graph.json patterns --access access.json
```

Each answer is `yes`, `no`, a filter, `no rule`, or `needs data` with the reason. Without `--access`, the published body is unchanged.
