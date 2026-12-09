---
'@opensaas/stack-core': minor
---

Add `getOrThrow()` to singleton lists: same arguments as `get()`, typed non-null, and throws the exported `SingletonRowUnavailableError` where `get()` would answer `null`.

```ts
const settings = await context.db.Settings.getOrThrow()
```
