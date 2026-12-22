---
'@opensaas/stack-storage': minor
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

Let a file or image field index its filename

Before removing a file, a field checks that no other row still uses it, which scans the table. On a large list, give the check an index:

```ts
attachment: file({ storage: 'documents', db: { indexFilename: true } })
```

It works for the JSON column and the Keystone columns, and adds a migration. A custom field can also ask for a GIN index on its own column with `index: 'gin'` in `getContractField`.
