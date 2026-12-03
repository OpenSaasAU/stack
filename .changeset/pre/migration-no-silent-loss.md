---
'@opensaas/stack-cli': patch
---

`opensaas migrate` no longer loses data silently: a Keystone `isIndexed: 'unique'` field stays unique, a schema that exists but cannot be read stops generation instead of producing an example config, and String, Int, BigInt and Decimal literal defaults are carried over (any other default is reported by name).
