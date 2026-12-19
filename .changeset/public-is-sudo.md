---
'@opensaas/stack-core': minor
---

Add `isSudo(context)`, a public way to tell whether a context was elevated with `sudo()`

It answers on request, `sudo()`, transaction, hook and `afterTransaction` contexts, so a hook no longer has to read `context._isSudo`:

```typescript
import { isSudo } from '@opensaas/stack-core'

validate: async ({ context, addValidationError }) => {
  if (isSudo(context)) return
  addValidationError('Only a system write may do this')
}
```
