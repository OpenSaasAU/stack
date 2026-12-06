---
'@opensaas/stack-cli': minor
---

`opensaas graph index` records the names a dynamic or namespace import uses instead of `*`

Each edge's `names` now lists the exported names the importer reads when the source shows them:

```ts
const { a, b: c } = await import('./x') // names: ['a', 'b']
import('./x').then(({ a }) => a) // names: ['a']
const mod = await import('./x')
mod.a() // names: ['a']

import * as ns from './x'
ns.a + ns.b // names: ['a', 'b']
```

Any other use of the binding (passing it, spreading it, computed access, a rest element) and `require()` keep `*`, so filtering edges by name never misses an importer.
